import { Outbox, VaultDocuments, readDocumentText, type OutboxStorage, type SyncStorage } from "@sync-hub/core/plugin";
import { hashContent, IgnoreRules, isTextPath, normalizeVaultPath, type ExchangeResponse, type StoredSyncEvent, type SyncEvent } from "@sync-hub/protocol";
import { MarkdownView, Notice, Platform, Plugin, PluginSettingTab, requestUrl, Setting, TFile, type App } from "obsidian";
import { RealtimeConnection } from "./realtime";
import { createDeviceKey, listRemoteVaults, type RemoteVault } from "./connection";
import { SYNC_LOG_VIEW, SyncLog, SyncLogView } from "./sync-log";

interface Settings {
  serverUrl: string;
  vaultName: string;
  apiKey: string;
  deviceId: string;
  cursor: number;
  sequence: number;
  exclusionRules: string;
}

const DEFAULT_SETTINGS: Settings = { serverUrl: "", vaultName: "", apiKey: "", deviceId: "", cursor: 0, sequence: 0, exclusionRules: "" };

class PluginDataStore implements SyncStorage, OutboxStorage {
  constructor(private readonly plugin: Plugin, private readonly settings: Settings, private readonly state: Record<string, string>) {}
  async get(key: string) { return this.state[key] ?? null; }
  async set(key: string, value: string) { this.state[key] = value; await this.persist(); }
  async delete(key: string) { delete this.state[key]; await this.persist(); }
  async keys() { return Object.keys(this.state); }
  async load() { return JSON.parse(this.state.outbox ?? "[]") as SyncEvent[]; }
  async save(events: SyncEvent[]) { this.state.outbox = JSON.stringify(events); await this.persist(); }
  private persist() { return this.plugin.saveData({ settings: this.settings, state: this.state }); }
}

export default class SyncHubPlugin extends Plugin {
  settings: Settings = DEFAULT_SETTINGS;
  private readonly log = new SyncLog();
  private documents = new VaultDocuments();
  private outbox?: Outbox;
  private store?: PluginDataStore;
  private syncing = false;
  private wakeAgain = false;
  private syncTimer?: ReturnType<typeof setTimeout>;
  private readonly pendingWrites = new Map<string, string>();
  private readonly observed = new Map<string, string>();
  private readonly debouncers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly fileChains = new Map<string, Promise<void>>();
  private scanTimer?: ReturnType<typeof setInterval>;
  private scanning = false;
  private statusBar?: HTMLElement;
  private realtime?: RealtimeConnection;
  private reconciled = false;
  private remoteApplying = false;
  private syncCompleted = false;
  private syncFailed = false;
  private boundVault = "";
  private readonly awaitingInitialization = new Set<string>();
  private syncingPromise?: Promise<void>;
  private ignored = new IgnoreRules([]);

  async onload() {
    const saved = await this.loadData() as { settings?: Settings; state?: Record<string, string> } | null;
    this.settings = { ...DEFAULT_SETTINGS, ...saved?.settings };
    this.ignored = new IgnoreRules(this.settings.exclusionRules.split("\n"));
    if (!this.settings.deviceId) this.settings.deviceId = crypto.randomUUID();
    this.store = new PluginDataStore(this, this.settings, saved?.state ?? {});
    this.outbox = new Outbox(this.store);
    await this.outbox.restore();
    for (const event of this.outbox.pending(Number.MAX_SAFE_INTEGER)) {
      if (event.initialize) this.awaitingInitialization.add(event.path);
    }
    for (const key of await this.store.keys()) if (key.startsWith("document:")) await this.documents.restore(key.slice(9), this.store);
    this.addSettingTab(new SyncHubSettingTab(this.app, this));
    this.statusBar = this.addStatusBarItem();
    this.statusBar.setText("Sync Hub: idle");
    this.addCommand({ id: "sync-now", name: "Sync now", callback: () => void this.sync(true) });
    this.registerView(SYNC_LOG_VIEW, (leaf) => new SyncLogView(leaf, this.log));
    this.addCommand({ id: "open-sync-log", name: "Open sync log", callback: () => {
      void this.openSyncLog().catch((error) => this.report("Could not open sync log", error));
    } });
    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.vault.on("modify", (file) => { if (file instanceof TFile) this.scheduleFile(file); }));
      this.registerEvent(this.app.vault.on("create", (file) => { if (file instanceof TFile) this.scheduleFile(file); }));
      this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile && !this.remoteApplying) {
          void this.rename(file, oldPath).catch((error) => this.report(`Could not capture rename of ${oldPath}`, error));
        }
      }));
      this.registerEvent(this.app.vault.on("delete", (file) => {
        if (file instanceof TFile && !this.remoteApplying) {
          void this.remove(file.path).catch((error) => this.report(`Could not capture deletion of ${file.path}`, error));
        }
      }));
      this.registerEvent(this.app.workspace.on("editor-change", (editor, info) => {
        if (info.file) this.scheduleEditor(info.file.path, editor.getValue());
      }));
      this.scheduleSync(0);
      if (Platform.isDesktopApp) this.scanTimer = setInterval(() => {
        void this.reconcileLocalVault().catch((error) => this.report("Could not scan local files", error));
      }, 2000);
      if (this.settings.serverUrl) {
        try {
          const url = new URL(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/realtime`);
          url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
          url.searchParams.set("vaultName", this.settings.vaultName);
          this.realtime = new RealtimeConnection(url.toString(), () => this.scheduleSync(0), async () => {
            const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/realtime-ticket?vault=${encodeURIComponent(this.settings.vaultName)}`, "GET");
            if (response.status !== 200) throw new Error(`Realtime authentication failed (HTTP ${response.status})`);
            return (response.json as unknown as { ticket: string }).ticket;
          }, (level, message) => this.log.write(level, message));
        } catch (error) { this.report("Could not configure realtime notifications", error); }
      }
    });
  }

  onunload() {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    for (const timer of this.debouncers.values()) clearTimeout(timer);
    this.realtime?.stop();
    if (this.scanTimer) clearInterval(this.scanTimer);
    this.app.workspace.detachLeavesOfType(SYNC_LOG_VIEW);
  }

  private async openSyncLog() {
    const { workspace } = this.app;
    let [leaf] = workspace.getLeavesOfType(SYNC_LOG_VIEW);
    if (!leaf) {
      leaf = workspace.getRightLeaf(false) ?? workspace.getLeaf("tab");
      await leaf.setViewState({ type: SYNC_LOG_VIEW, active: true });
    }
    await workspace.revealLeaf(leaf);
  }

  private scheduleEditor(path: string, content: string) {
    if (!this.reconciled || this.remoteApplying || this.ignored.ignores(path)) return;
    this.pendingWrites.set(path, content);
    this.observed.set(path, content);
    const existing = this.debouncers.get(path);
    if (existing) clearTimeout(existing);
    this.debouncers.set(path, setTimeout(() => {
      this.debouncers.delete(path);
      this.serialize(path, () => this.captureText(path, content));
    }, 250));
    this.realtime?.activity();
  }

  private serialize(path: string, work: () => Promise<void>): void {
    const previous = this.fileChains.get(path) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(work);
    this.fileChains.set(path, next);
    void next.finally(() => { if (this.fileChains.get(path) === next) this.fileChains.delete(path); });
  }

  private async http(url: string, method: string, body?: string | ArrayBuffer): Promise<{ status: number; json: ExchangeResponse; bytes: ArrayBuffer }> {
    const response = await requestUrl({ url, method, body, headers: { Authorization: `Bearer ${this.settings.apiKey}`, "Content-Type": typeof body === "string" ? "application/json" : "application/octet-stream" }, throw: false });
    const isJson = response.headers["content-type"]?.includes("application/json") ?? false;
    return { status: response.status, json: isJson ? response.json as ExchangeResponse : {} as ExchangeResponse, bytes: response.arrayBuffer };
  }

  private scheduleFile(file: TFile) {
    if (!this.reconciled || this.remoteApplying || this.ignored.ignores(file.path)) return;
    const existing = this.debouncers.get(file.path);
    if (existing) clearTimeout(existing);
    this.debouncers.set(file.path, setTimeout(() => {
      this.debouncers.delete(file.path);
      this.serialize(file.path, () => this.captureFile(file));
    }, 100));
  }

  private async captureText(path: string, content: string) {
    try {
      const normalized = normalizeVaultPath(path);
      const initialize = !this.documents.has(normalized);
      this.documents.observe(normalized, content);
      if (this.awaitingInitialization.has(normalized)) return;
      await this.enqueueDocument(normalized, initialize);
    } catch (error) { this.report(`Could not capture edit to ${path}`, error); }
  }

  private async captureFile(file: TFile) {
    try {
      const path = normalizeVaultPath(file.path);
      if (path.startsWith(`${this.app.vault.configDir}/plugins/${this.manifest.id}/`)) return;
      if (path.startsWith(`${this.app.vault.configDir}/`)) return;
      if (isTextPath(path)) {
        const content = await this.app.vault.read(file);
        if (this.pendingWrites.has(path) && this.pendingWrites.get(path) !== content) return;
        if (this.pendingWrites.get(path) === content) {
          this.pendingWrites.delete(path);
          return;
        }
        this.observed.set(path, content);
        await this.captureText(path, content);
      } else {
        const bytes = new Uint8Array(await this.app.vault.readBinary(file));
        const hash = await hashContent(bytes);
        if (this.observed.get(path) === hash) return;
        await this.uploadBlob(hash, bytes);
        await this.enqueue({ operation: "upsert", path, kind: "binary", payload: hash, size: bytes.length, mtime: file.stat.mtime });
        this.observed.set(path, hash);
      }
    } catch (error) { this.report(`Could not capture local file ${file.path}`, error); }
  }

  private async rename(file: TFile, oldPath: string) {
    if (this.ignored.ignores(file.path)) return;
    const normalized = normalizeVaultPath(oldPath);
    this.documents.move(normalized, file.path);
    await this.documents.checkpoint(file.path, this.store!);
    await this.store?.delete(`document:${normalized}`);
    await this.enqueue({ operation: "rename", path: file.path, oldPath: normalizeVaultPath(oldPath) });
    await this.captureFile(file);
  }

  private async remove(path: string) {
    if (this.ignored.ignores(path)) return;
    await this.enqueue({ operation: "delete", path: normalizeVaultPath(path) });
  }

  private async enqueueDocument(path: string, initialize: boolean) {
    if (!this.store) return;
    const event = this.documents.exportEvent({ eventId: crypto.randomUUID(), deviceId: this.settings.deviceId, sequence: ++this.settings.sequence, operation: "upsert", path, initialize });
    if (event) {
      if (initialize) this.awaitingInitialization.add(path);
      await this.outbox?.enqueue(event);
    }
    await this.documents.checkpoint(path, this.store);
    this.scheduleSync(0);
  }

  private async enqueue(event: Omit<SyncEvent, "eventId" | "deviceId" | "sequence">) {
    await this.outbox?.enqueue({ ...event, eventId: crypto.randomUUID(), deviceId: this.settings.deviceId, sequence: ++this.settings.sequence });
    this.scheduleSync(0);
  }

  private scheduleSync(delay: number) {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => void this.sync(), delay);
  }

  async sync(manual = false) {
    if (this.syncing) {
      if (manual) this.log.write("info", "Sync already running.");
      return;
    }
    if (!this.settings.serverUrl || !this.settings.vaultName || !this.settings.apiKey) {
      if (manual) this.report("Sync could not start", "Configure the server URL, vault, and API key in plugin settings.");
      return;
    }
    if (this.boundVault && this.boundVault !== this.settings.vaultName) {
      if (manual || !this.syncFailed) this.report("Sync could not start", "Reload the plugin before switching vaults.");
      this.syncFailed = true;
      return;
    }
    this.boundVault = this.settings.vaultName;
    if (this.syncingPromise) return this.syncingPromise;
    this.syncing = true;
    if (manual) this.log.write("info", "Manual sync started.");
    this.syncingPromise = this.runSync(manual);
    return this.syncingPromise;
  }

  private async runSync(manual: boolean): Promise<void> {
    const firstSync = !this.syncCompleted;
    let accepted = 0;
    let received = 0;
    try {
      do {
        this.wakeAgain = false;
        const events = this.reconciled ? this.outbox?.pending() ?? [] : [];
        const cursorBefore = this.settings.cursor;
        const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/sync/exchange?vault=${encodeURIComponent(this.settings.vaultName)}`, "POST", JSON.stringify({ vault: this.settings.vaultName, deviceId: this.settings.deviceId, cursor: this.settings.cursor, events }));
        if (response.status !== 200) throw new Error(`HTTP ${response.status}: ${(response.json as ExchangeResponse & { error?: string }).error ?? "Unknown server error"}`);
        this.realtime?.activity();
        const result = response.json;
        accepted += result.accepted.length;
        received += result.events.filter((event) => event.deviceId !== this.settings.deviceId).length;
        const pendingInitializations = new Map((this.outbox?.pending() ?? []).filter((event) => event.initialize).map((event) => [event.eventId, event]));
        const confirmedInitializations = new Set<string>();
        for (const event of result.events) {
          const initial = pendingInitializations.get(event.eventId);
          if (initial && event.payload) {
            const local = this.pendingWrites.get(event.path) ?? await this.readLocal(event.path) ?? this.documents.text(event.path);
            this.documents.rebase(event.path, event.payload, local);
            this.awaitingInitialization.delete(event.path);
            confirmedInitializations.add(event.eventId);
            await this.captureText(event.path, local);
          } else if (event.deviceId !== this.settings.deviceId) {
            await this.applyRemote(event);
          }
        }
        await this.outbox?.acknowledge([...confirmedInitializations, ...[...result.accepted, ...result.duplicate]
          .filter((id) => !pendingInitializations.has(id))]);
        this.settings.cursor = Math.max(this.settings.cursor, result.cursor);
        await this.store?.set("checkpoint", JSON.stringify(this.settings));
        if (!this.reconciled && !result.hasMore) {
          this.reconciled = true;
          await this.reconcileLocalVault();
        }
        this.statusBar?.setText("Sync Hub: synced");
        if (result.hasMore) this.wakeAgain = true;
        if (events.length && this.settings.cursor === cursorBefore) this.wakeAgain = true;
        if (this.outbox?.pending().length) this.wakeAgain = true;
        if (!this.syncCompleted) { this.syncCompleted = true; this.wakeAgain = true; }
        this.scheduleSync(result.pollAfterMs);
      } while (this.wakeAgain);
      if (manual || firstSync || this.syncFailed || accepted || received) {
        const summary = accepted || received ? `${accepted} changes sent, ${received} received.` : "No changes to sync.";
        this.log.write("info", `Sync completed. ${summary}`);
      }
      this.syncFailed = false;
    } catch (error) {
      this.syncFailed = true;
      this.report("Sync failed (retrying in 15 seconds)", error);
      this.statusBar?.setText("Sync Hub: retrying");
      this.scheduleSync(15000);
    } finally {
      this.syncing = false;
      this.syncingPromise = undefined;
    }
  }

  private async applyRemote(event: StoredSyncEvent) {
    if (this.ignored.ignores(event.path)) return;
    this.remoteApplying = true;
    try {
    if (event.operation === "rename" && event.oldPath) {
      const source = this.app.vault.getAbstractFileByPath(event.oldPath);
      if (source) await this.app.vault.rename(source, event.path);
      this.observed.delete(event.oldPath);
      this.pendingWrites.delete(event.oldPath);
      this.documents.move(event.oldPath, event.path);
      await this.documents.checkpoint(event.path, this.store!);
      await this.store?.delete(`document:${event.oldPath}`);
      return;
    }
    if (event.operation === "delete") {
      const file = this.app.vault.getAbstractFileByPath(event.path);
      if (file) await this.app.vault.delete(file);
      this.observed.delete(event.path);
      this.pendingWrites.delete(event.path);
      return;
    }
    if (!event.payload) return;
    if (event.kind === "text") {
      const localEdit = this.pendingWrites.get(event.path);
      if (localEdit !== undefined) {
        const timer = this.debouncers.get(event.path);
        if (timer) clearTimeout(timer);
        this.debouncers.delete(event.path);
        await this.fileChains.get(event.path);
        await this.captureText(event.path, localEdit);
        this.pendingWrites.delete(event.path);
      }
      this.documents.import(event.path, event.payload);
      const content = this.documents.text(event.path);
      this.observed.set(event.path, content);
      const file = this.app.vault.getAbstractFileByPath(event.path);
      if (file instanceof TFile) await this.app.vault.modify(file, content);
      else if (!file) { await this.ensureParent(event.path); await this.app.vault.create(event.path, content); }
      await this.documents.checkpoint(event.path, this.store!);
      for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
        const view = leaf.view;
        if (view instanceof MarkdownView && view.file?.path === event.path) {
          const editor = view.editor;
          if (editor.getValue() !== content) {
            const cursor = editor.getCursor();
            editor.setValue(content);
            editor.setCursor(cursor);
          }
        }
      }
    } else {
      const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/blobs/${event.payload}?vault=${encodeURIComponent(this.settings.vaultName)}`, "GET");
      if (response.status !== 200) throw new Error(`Attachment download failed (HTTP ${response.status})`);
      const bytes = response.bytes;
      const hash = await hashContent(new Uint8Array(bytes));
      if (hash !== event.payload) throw new Error("Attachment integrity check failed");
      this.observed.set(event.path, hash);
      const file = this.app.vault.getAbstractFileByPath(event.path);
      if (file instanceof TFile) await this.app.vault.modifyBinary(file, bytes);
      else if (!file) { await this.ensureParent(event.path); await this.app.vault.createBinary(event.path, bytes); }
    }
    } catch (error) {
      throw new Error(`Could not apply remote ${event.operation} for ${event.path}: ${this.errorMessage(error)}`, { cause: error });
    } finally {
      this.remoteApplying = false;
    }
  }

  private async uploadBlob(hash: string, bytes: Uint8Array) {
    const head = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/blobs/${hash}?vault=${encodeURIComponent(this.settings.vaultName)}`, "HEAD");
    if (head.status === 200) return;
    const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/blobs/${hash}?vault=${encodeURIComponent(this.settings.vaultName)}`, "PUT", bytes.buffer as ArrayBuffer);
    if (response.status !== 200) throw new Error(`Attachment upload failed (HTTP ${response.status})`);
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";
  }

  private report(context: string, error: unknown) {
    console.error("Obsidian Sync Hub", error);
    const detail = this.errorMessage(error);
    const message = `${context}: ${detail}`;
    const safeMessage = this.settings.apiKey ? message.replaceAll(this.settings.apiKey, "[redacted]") : message;
    this.log.write("error", safeMessage);
    new Notice(safeMessage);
  }

  private async readLocal(path: string): Promise<string | null> {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? await this.app.vault.read(file) : null;
  }

  private async ensureParent(path: string): Promise<void> {
    const parts = path.split("/").slice(0, -1);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) await this.app.vault.createFolder(current);
    }
  }

  setExclusionRules(value: string) {
    this.settings.exclusionRules = value;
    this.ignored = new IgnoreRules(value.split("\n"));
  }

  async saveSettings() {
    const data = await this.loadData() ?? {};
    await this.saveData({ ...data, settings: this.settings });
  }

  private async reconcileLocalVault() {
    if (!this.reconciled || this.scanning || this.remoteApplying) return;
    this.scanning = true;
    try {
      for (const file of this.app.vault.getFiles()) {
        if (this.ignored.ignores(file.path) || file.path.startsWith(`${this.app.vault.configDir}/`)) continue;
        if (this.awaitingInitialization.has(file.path) || this.fileChains.has(file.path) || this.debouncers.has(file.path)) continue;
        if (!isTextPath(file.path)) {
          await this.captureFile(file);
          continue;
        }
        const content = this.pendingWrites.get(file.path) ?? await this.app.vault.read(file);
        if (this.observed.get(file.path) === content) continue;
        this.observed.set(file.path, content);
        await this.captureText(file.path, content);
      }
    } finally {
      this.scanning = false;
    }
  }

}

class SyncHubSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: SyncHubPlugin) { super(app, plugin); }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName("Server URL").addText((text) => text.setPlaceholder("https://sync.example.com").setValue(this.plugin.settings.serverUrl).onChange(async (value) => { this.plugin.settings.serverUrl = value.trim(); await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName("Vault").setDesc("Use username/vaultname, for example alice/notes.").addText((text) => text.setPlaceholder("alice/notes").setValue(this.plugin.settings.vaultName).onChange(async (value) => { this.plugin.settings.vaultName = value.trim(); await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName("API key").addText((text) => { text.inputEl.type = "password"; return text.setValue(this.plugin.settings.apiKey).onChange(async (value) => { this.plugin.settings.apiKey = value.trim(); await this.plugin.saveSettings(); }); });
    new Setting(containerEl).addButton((button) => button.setButtonText("Sync now").onClick(() => void this.plugin.sync(true)));
    new Setting(containerEl).setName("Excluded paths").setDesc("One gitignore-style rule per line. Changes affect future synchronization.").addTextArea((text) => text.setValue(this.plugin.settings.exclusionRules).onChange(async (value) => { this.plugin.setExclusionRules(value); await this.plugin.saveSettings(); }));
  }
}
