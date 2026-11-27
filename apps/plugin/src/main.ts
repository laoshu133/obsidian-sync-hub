import { Outbox, VaultDocuments, readDocumentText, type OutboxStorage, type SyncStorage } from "@sync-hub/core/plugin";
import { hashContent, IgnoreRules, isTextPath, normalizeName, normalizeVaultPath, type ExchangeResponse, type StoredSyncEvent, type SyncEvent } from "@sync-hub/protocol";
import { type ButtonComponent, MarkdownView, Modal, Notice, Platform, Plugin, PluginSettingTab, requestUrl, Setting, TFile, type App } from "obsidian";
import { RealtimeConnection } from "./realtime";
import { checkManualVault, hasRemoteCheckpoint, listRemoteVaults, normalizeServerUrl, type RemoteVault } from "./connection";
import { conflictCopyPath, mergeStrategies, RemoteVaultContents, type MergeStrategy } from "./initial-merge";
import { readConfigChanges } from "./obsidian-config";
import { SYNC_LOG_VIEW, SyncLog, SyncLogView } from "./sync-log";

interface Settings {
  serverUrl: string;
  vaultName: string;
  vaultId?: string;
  cursorEventId?: string;
  expectEmpty?: boolean;
  initialMerge?: MergeStrategy;
  apiKey: string;
  deviceId: string;
  cursor: number;
  sequence: number;
  exclusionRules: string;
}

const DEFAULT_SETTINGS: Settings = { serverUrl: "", vaultName: "", apiKey: "", deviceId: "", cursor: 0, sequence: 0, exclusionRules: "" };

interface SavedBinding {
  settings: Settings;
  state: Record<string, string>;
}

type Connection = { serverUrl: string; apiKey: string; vaultName: string; vaultId?: string };

class PluginDataStore implements SyncStorage, OutboxStorage {
  constructor(private readonly persist: (state: Record<string, string>) => Promise<void>, private readonly state: Record<string, string>) {}
  async get(key: string) { return this.state[key] ?? null; }
  async set(key: string, value: string) { this.state[key] = value; await this.persist(this.state); }
  async delete(key: string) { delete this.state[key]; await this.persist(this.state); }
  async keys() { return Object.keys(this.state); }
  async load() { return JSON.parse(this.state.outbox ?? "[]") as SyncEvent[]; }
  async save(events: SyncEvent[]) { this.state.outbox = JSON.stringify(events); await this.persist(this.state); }
  snapshot() { return { ...this.state }; }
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
  private switchingConnection = false;
  private historyBlocked = false;
  private previousBindings: SavedBinding[] = [];
  private readonly awaitingInitialization = new Set<string>();
  private syncingPromise?: Promise<void>;
  private ignored = new IgnoreRules([]);
  private nextConfigScan = 0;
  private configSyncFailed = false;

  async onload() {
    const saved = await this.loadData() as (Partial<SavedBinding> & { previousBindings?: SavedBinding[] }) | null;
    this.settings = { ...DEFAULT_SETTINGS, ...saved?.settings };
    this.previousBindings = saved?.previousBindings ?? [];
    this.ignored = new IgnoreRules(this.settings.exclusionRules.split("\n"));
    if (!this.settings.deviceId) this.settings.deviceId = crypto.randomUUID();
    await this.loadState(saved?.state ?? {});
    this.addSettingTab(new SyncHubSettingTab(this.app, this));
    this.statusBar = this.addStatusBarItem();
    this.statusBar.setText("Sync Hub: idle");
    this.addCommand({ id: "sync-now", name: "Sync now", callback: () => void this.sync(true) });
    this.addCommand({ id: "apply-connection-file", name: "Apply connection from file", callback: () => {
      void this.applyConnectionFile().catch((error) => this.report("Could not apply connection file", error));
    } });
    this.registerView(SYNC_LOG_VIEW, (leaf) => new SyncLogView(leaf, this.log));
    this.addCommand({ id: "open-sync-log", name: "Open sync log", callback: () => {
      void this.openSyncLog().catch((error) => this.report("Could not open sync log", error));
    } });
    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.vault.on("modify", (file) => { if (file instanceof TFile) this.scheduleFile(file); }));
      this.registerEvent(this.app.vault.on("create", (file) => { if (file instanceof TFile) this.scheduleFile(file); }));
      this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile && this.reconciled && !this.switchingConnection && !this.remoteApplying) {
          void this.rename(file, oldPath).catch((error) => this.report(`Could not capture rename of ${oldPath}`, error));
        }
      }));
      this.registerEvent(this.app.vault.on("delete", (file) => {
        if (file instanceof TFile && this.reconciled && !this.switchingConnection && !this.remoteApplying) {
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
      this.connectRealtime();
    });
  }

  private async loadState(state: Record<string, string>) {
    this.documents = new VaultDocuments();
    this.nextConfigScan = 0;
    this.awaitingInitialization.clear();
    this.store = new PluginDataStore((value) => this.persistState(value), state);
    this.outbox = new Outbox(this.store);
    await this.outbox.restore();
    for (const event of this.outbox.pending(Number.MAX_SAFE_INTEGER)) {
      if (event.initialize) this.awaitingInitialization.add(event.path);
    }
    for (const key of await this.store.keys()) {
      if (key.startsWith("document:")) await this.documents.restore(key.slice(9), this.store);
    }
  }

  private vaultSelector(): string {
    return this.settings.vaultId || this.settings.vaultName;
  }

  private connectRealtime() {
    this.realtime?.stop();
    this.realtime = undefined;
    if (!this.settings.serverUrl || !this.vaultSelector() || !this.settings.apiKey) return;
    const endpoint = this.settings.serverUrl.replace(/\/$/, "");
    const selector = this.vaultSelector();
    try {
      const url = new URL(`${endpoint}/api/v1/realtime`);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("vaultName", selector);
      this.realtime = new RealtimeConnection(url.toString(), () => this.scheduleSync(0), async () => {
        const response = await this.http(`${endpoint}/api/v1/realtime-ticket?vault=${encodeURIComponent(selector)}`, "GET");
        if (response.status !== 200) throw new Error(`Realtime authentication failed (HTTP ${response.status})`);
        return (response.json as unknown as { ticket: string }).ticket;
      }, (level, message) => this.log.write(level, message));
    } catch (error) {
      this.report("Could not configure realtime notifications", error);
    }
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
    if (this.switchingConnection || !this.reconciled || this.remoteApplying || !this.isSyncable(path)) return;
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
    if (this.switchingConnection || !this.reconciled || this.remoteApplying || !this.isSyncable(file.path)) return;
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
      if (!this.isSyncable(path)) return;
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
    if (!this.isSyncable(file.path) || this.isConfigPath(oldPath)) return;
    const normalized = normalizeVaultPath(oldPath);
    this.documents.move(normalized, file.path);
    await this.documents.checkpoint(file.path, this.store!);
    await this.store?.delete(`document:${normalized}`);
    await this.enqueue({ operation: "rename", path: file.path, oldPath: normalizeVaultPath(oldPath) });
    await this.captureFile(file);
  }

  private async remove(path: string) {
    if (!this.isSyncable(path)) return;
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
    if (this.switchingConnection || this.historyBlocked) {
      if (manual && this.historyBlocked) this.report("Sync is paused", "Check the vault connection and server backup.");
      return;
    }
    if (this.syncing) {
      if (manual) this.log.write("info", "Sync already running.");
      this.wakeAgain = true;
      return;
    }
    if (!this.settings.serverUrl || !this.settings.vaultName || !this.settings.apiKey) {
      if (manual) this.report("Sync could not start", "Configure the server URL, vault, and API key in plugin settings.");
      return;
    }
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
    let pollAfter = 5000;
    try {
      if (this.settings.initialMerge && !this.switchingConnection) await this.mergeInitialFiles(this.settings.initialMerge);
      do {
        this.wakeAgain = false;
        const events = this.reconciled ? this.outbox?.pending() ?? [] : [];
        const cursorBefore = this.settings.cursor;
        const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/sync/exchange?vault=${encodeURIComponent(this.vaultSelector())}`, "POST", JSON.stringify({ vault: this.vaultSelector(), deviceId: this.settings.deviceId, cursor: this.settings.cursor, cursorEventId: this.settings.cursorEventId, expectEmpty: this.settings.expectEmpty, events }));
        if (response.status !== 200) {
          const { code, error } = response.json as ExchangeResponse & { code?: string; error?: string };
          if (code === "SYNC_HISTORY_CHANGED" || (response.status === 400 && error?.startsWith("Device cursor is ahead"))) {
            this.historyBlocked = true;
            this.report("Sync is paused", error ?? "Check the vault connection and server backup.");
            this.statusBar?.setText("Sync Hub: check connection");
            this.realtime?.stop();
            return;
          }
          throw new Error(`HTTP ${response.status}: ${error ?? "Unknown server error"}`);
        }
        this.settings.expectEmpty = undefined;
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
        if (result.cursor >= this.settings.cursor) {
          this.settings.cursor = result.cursor;
          this.settings.cursorEventId = result.cursorEventId ?? result.events.at(-1)?.eventId ?? this.settings.cursorEventId;
        }
        await this.saveSettings();
        if (!this.reconciled && !result.hasMore && !this.switchingConnection) {
          this.reconciled = true;
          await this.reconcileLocalVault();
        }
        this.statusBar?.setText("Sync Hub: synced");
        if (result.hasMore) this.wakeAgain = true;
        if (events.length && this.settings.cursor === cursorBefore) this.wakeAgain = true;
        if (this.outbox?.pending().length) this.wakeAgain = true;
        if (!this.syncCompleted) { this.syncCompleted = true; this.wakeAgain = true; }
        pollAfter = result.pollAfterMs;
      } while (this.wakeAgain);
      if (manual || firstSync || this.syncFailed || accepted || received) {
        const summary = accepted || received ? `${accepted} changes sent, ${received} received.` : "No changes to sync.";
        this.log.write("info", `Sync completed. ${summary}`);
      }
      this.syncFailed = false;
      if (this.reconciled && !this.switchingConnection) await this.publishObsidianConfig(manual);
      this.scheduleSync(this.wakeAgain || this.outbox?.pending().length ? 0 : pollAfter);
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
    if (!this.isSyncable(event.path) || (event.oldPath && this.isConfigPath(event.oldPath))) return;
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
      const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/blobs/${event.payload}?vault=${encodeURIComponent(this.vaultSelector())}`, "GET");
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
    const head = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/blobs/${hash}?vault=${encodeURIComponent(this.vaultSelector())}`, "HEAD");
    if (head.status === 200) return;
    const response = await this.http(`${this.settings.serverUrl.replace(/\/$/, "")}/api/v1/blobs/${hash}?vault=${encodeURIComponent(this.vaultSelector())}`, "PUT", bytes.buffer as ArrayBuffer);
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

  private persistState(state: Record<string, string>) {
    return this.saveData({ settings: this.settings, state, previousBindings: this.previousBindings });
  }

  async saveSettings() {
    await this.persistState(this.store?.snapshot() ?? {});
  }

  private async applyConnectionFile() {
    const path = `${this.app.vault.configDir}/plugins/${this.manifest.id}/connection.json`;
    const adapter = this.app.vault.adapter;
    if (!await adapter.exists(path)) throw new Error("connection.json is missing from the plugin directory.");
    let input: unknown;
    try {
      input = JSON.parse(await adapter.read(path));
    } catch {
      throw new Error("Read a valid connection.json in the plugin directory.");
    }
    if (typeof input !== "object" || input === null || !("serverUrl" in input) || typeof input.serverUrl !== "string" ||
      !("apiKey" in input) || typeof input.apiKey !== "string" || !input.apiKey.trim() ||
      !("vaultId" in input) || typeof input.vaultId !== "string") {
      throw new Error("connection.json needs serverUrl, apiKey, and vaultId.");
    }
    const { serverUrl: url, apiKey: key, vaultId } = input;
    const serverUrl = normalizeServerUrl(url);
    const apiKey = key.trim();
    const vault = (await listRemoteVaults(serverUrl, apiKey))?.find((item) => item.id === vaultId);
    if (!vault) throw new Error("The selected vault is unavailable to this API key.");
    const applied = await this.applyConnection({ serverUrl, apiKey, vaultName: vault.name, vaultId: vault.id },
      vault.cursor, vault.owner, vault.cursor ? "keep-both" : "continue");
    if (!applied) throw new Error("Another connection change is in progress. Try again in a moment.");
    await adapter.remove(path);
    this.log.write("info", `Connected to ${vault.owner}/${vault.name}.`);
  }

  async applyConnection(connection: Connection, remoteCursor: number, owner?: string, initialStrategy?: MergeStrategy | "continue") {
    if (this.switchingConnection) return false;
    this.switchingConnection = true;
    const previousSettings = this.settings;
    const previousBindings = this.previousBindings;
    let previousState: Record<string, string> | undefined;
    try {
      await this.syncingPromise;
      const settings = this.settings;
      const oldSelector = settings.vaultName.split("/");
      const sameEndpoint = settings.serverUrl.replace(/\/+$/, "") === connection.serverUrl;
      const sameVault = settings.vaultId ? settings.vaultId === connection.vaultId
        : sameEndpoint && oldSelector.at(-1) === connection.vaultName &&
          (oldSelector.length === 2 && owner ? owner === oldSelector[0] : settings.apiKey === connection.apiKey);
      const sameHistory = sameVault && !settings.expectEmpty && settings.cursor <= remoteCursor &&
        (!settings.cursorEventId || await hasRemoteCheckpoint(connection.serverUrl, connection.apiKey,
          connection.vaultId ?? connection.vaultName, settings.cursor, settings.cursorEventId));
      if (sameHistory) {
        previousState = this.store?.snapshot() ?? {};
        this.settings = { ...settings, ...connection };
        await this.persistState(previousState);
        this.historyBlocked = false;
        this.connectRealtime();
        return true;
      }

      if (this.scanning || this.debouncers.size || this.fileChains.size || this.pendingWrites.size) {
        throw new Error("Local changes are being saved. Try applying the connection again in a moment.");
      }
      const fileCount = this.app.vault.getFiles().filter((file) => this.isSyncable(file.path)).length;
      const choice = fileCount ? initialStrategy ?? await this.chooseConnectionStrategy(connection.vaultName, fileCount, remoteCursor) : "continue";
      if (!choice) return false;

      previousState = this.store?.snapshot() ?? {};
      if (settings.serverUrl && settings.vaultName && (settings.cursor || Object.keys(previousState).length)) {
        // Keep pending events and document snapshots associated with their original destination.
        const { checkpoint: _legacyCheckpoint, ...archivedState } = previousState;
        this.previousBindings = [...this.previousBindings, { settings: { ...settings, apiKey: "" }, state: archivedState }];
      }
      this.settings = { ...DEFAULT_SETTINGS, ...connection, deviceId: crypto.randomUUID(),
        exclusionRules: settings.exclusionRules, expectEmpty: remoteCursor === 0 && fileCount > 0,
        initialMerge: choice === "continue" ? undefined : choice };
      await this.persistState({});
      await this.loadState({});
      this.observed.clear();
      this.reconciled = false;
      this.syncCompleted = false;
      this.syncFailed = false;
      this.historyBlocked = false;
      this.connectRealtime();
      return true;
    } catch (error) {
      if (previousState && this.settings !== previousSettings) {
        this.settings = previousSettings;
        this.previousBindings = previousBindings;
        await this.loadState(previousState);
        await this.persistState(previousState);
      }
      throw error;
    } finally {
      this.switchingConnection = false;
      this.scheduleSync(0);
    }
  }

  private isConfigPath(path: string) {
    return [this.app.vault.configDir, ".obsidian"].some((directory) => path === directory || path.startsWith(`${directory}/`));
  }

  private isSyncable(path: string) {
    return !this.ignored.ignores(path) && !this.isConfigPath(path);
  }

  private async publishObsidianConfig(manual: boolean) {
    const now = Date.now();
    if (!this.store || (!manual && now < this.nextConfigScan)) return;
    this.nextConfigScan = now + 5000;
    const store = this.store;
    try {
      const published = JSON.parse(await store.get("obsidian-config") ?? "{}");
      const { files, checkpoint } = await readConfigChanges(this.app.vault.adapter, this.app.vault.configDir,
        published, (path) => this.ignored.ignores(path), now);
      if (!Object.keys(files).length) return;
      const endpoint = this.settings.serverUrl.replace(/\/$/, "");
      const response = await this.http(`${endpoint}/api/v1/sync/obsidian-config?vault=${encodeURIComponent(this.vaultSelector())}`,
        "PUT", JSON.stringify(files));
      if (response.status === 404 || response.status === 405) {
        this.nextConfigScan = now + 60_000;
        return;
      }
      if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
      await store.set("obsidian-config", JSON.stringify(checkpoint));
      this.configSyncFailed = false;
    } catch (error) {
      if (manual || !this.configSyncFailed) this.log.write("error", `Could not sync Obsidian settings: ${this.errorMessage(error)}`);
      this.configSyncFailed = true;
    }
  }

  private chooseConnectionStrategy(name: string, files: number, remoteCursor: number): Promise<MergeStrategy | "continue" | undefined> {
    return new Promise((resolve) => {
      let choice: MergeStrategy | "continue" | undefined;
      const modal = new Modal(this.app);
      const empty = remoteCursor === 0;
      modal.setTitle(empty ? "Connect to an empty vault?" : "Connect to a different vault history?");
      modal.contentEl.createEl("p", { text: empty ? `${files} local files will be uploaded to ${name}.`
        : `Files unique to either vault are kept. Choose how to handle files with different content at the same path in ${name}.` });
      const controls = new Setting(modal.contentEl)
        .addButton((button) => button.setButtonText("Cancel").onClick(() => modal.close()));
      if (empty) controls.addButton((button) => button.setButtonText("Upload local files").setCta().onClick(() => {
        choice = "continue";
        modal.close();
      }));
      else for (const strategy of ["keep-both", "local", "server"] as const) {
        controls.addButton((button) => {
          button.setButtonText(mergeStrategies[strategy]).onClick(() => { choice = strategy; modal.close(); });
          if (strategy === "keep-both") button.setCta();
        });
      }
      modal.onClose = () => resolve(choice);
      modal.open();
    });
  }

  private async mergeInitialFiles(strategy: MergeStrategy) {
    const remote = new RemoteVaultContents();
    let cursor = 0;
    let cursorEventId: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const response = await this.http(`${this.settings.serverUrl}/api/v1/sync/pull?vault=${encodeURIComponent(this.vaultSelector())}&cursor=${cursor}`, "GET");
      if (response.status !== 200) throw new Error(`Could not load the remote vault (HTTP ${response.status}).`);
      if (response.json.hasMore && response.json.cursor <= cursor) throw new Error("The vault returned an invalid cursor.");
      for (const event of response.json.events) remote.append(event);
      cursor = response.json.cursor;
      cursorEventId = response.json.cursorEventId ?? response.json.events.at(-1)?.eventId ?? cursorEventId;
      hasMore = response.json.hasMore;
    }

    const files = remote.files().filter(({ path }) => this.isSyncable(path));
    const remotePaths = new Set(files.map(({ path }) => path));
    for (const { path } of files) {
      const parts = path.split("/");
      const local = this.app.vault.getAbstractFileByPath(path);
      if (local && !(local instanceof TFile)) {
        throw new Error(`A local folder occupies ${path}. Move it before retrying.`);
      }
      for (let depth = 1; depth < parts.length; depth++) {
        const parent = parts.slice(0, depth).join("/");
        if (remotePaths.has(parent) || this.app.vault.getAbstractFileByPath(parent) instanceof TFile) {
          throw new Error(`A file occupies the folder path ${parent}. Resolve it before retrying.`);
        }
      }
    }

    for (const event of files) {
      const { path } = event;
      const local = this.app.vault.getAbstractFileByPath(path);
      const text = event.kind === "text";
      const snapshot = text ? remote.snapshot(path) : undefined;
      if (local instanceof TFile) {
        const localContent = text ? await this.app.vault.read(local) : await this.app.vault.readBinary(local);
        const digest = await hashContent(typeof localContent === "string" ? new TextEncoder().encode(localContent) : new Uint8Array(localContent));
        const identical = text ? localContent === remote.text(path) : digest === event.payload;
        if (identical || strategy === "local") {
          if (identical) this.observed.set(path, text ? remote.text(path) : digest);
          if (snapshot) {
            this.documents.import(path, snapshot);
            await this.documents.checkpoint(path, this.store!);
          }
          continue;
        }
        if (strategy === "keep-both") await this.saveConflictCopy(path, localContent, digest, remotePaths);
      }
      await this.applyRemote({ ...event, payload: snapshot ?? event.payload });
    }

    this.settings.cursor = cursor;
    this.settings.cursorEventId = cursorEventId;
    this.settings.initialMerge = undefined;
    await this.saveSettings();
    this.reconciled = true;
    await this.reconcileLocalVault();
  }

  private async saveConflictCopy(path: string, content: string | ArrayBuffer, digest: string, remotePaths: Set<string>) {
    for (let index = 0; ; index++) {
      const copy = conflictCopyPath(path, digest, index);
      if (remotePaths.has(copy)) continue;
      const existing = this.app.vault.getAbstractFileByPath(copy);
      if (existing instanceof TFile) {
        const bytes = await this.app.vault.readBinary(existing);
        if (await hashContent(new Uint8Array(bytes)) === digest) return;
        continue;
      }
      if (existing) continue;
      if (typeof content === "string") await this.app.vault.create(copy, content);
      else await this.app.vault.createBinary(copy, content);
      return;
    }
  }

  private async reconcileLocalVault() {
    if (this.switchingConnection || !this.reconciled || this.scanning || this.remoteApplying) return;
    this.scanning = true;
    try {
      for (const file of this.app.vault.getFiles()) {
        if (!this.isSyncable(file.path)) continue;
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
    this.renderConnection(containerEl);
    new Setting(containerEl).addButton((button) => button.setButtonText("Sync now").onClick(() => void this.plugin.sync(true)));
    new Setting(containerEl).setName("Excluded paths").setDesc("One gitignore-style rule per line. Changes affect future synchronization.").addTextArea((text) => text.setValue(this.plugin.settings.exclusionRules).onChange(async (value) => { this.plugin.setExclusionRules(value); await this.plugin.saveSettings(); }));
  }

  private renderConnection(container: HTMLElement) {
    const saved = this.plugin.settings;
    let serverInput = saved.serverUrl;
    let key = saved.apiKey;
    let manualName = saved.vaultName.split("/").at(-1) ?? "";
    let revision = 0;
    let vaults: RemoteVault[] | null = null;
    let selected: RemoteVault | undefined;
    let validatedServer = "";
    let loading: ReturnType<typeof setTimeout>;
    let applying = false;

    new Setting(container).setName("Server URL").addText((text) => text.setPlaceholder("https://sync.example.com")
      .setValue(serverInput).onChange((value) => { serverInput = value; refresh(); }));
    new Setting(container).setName("API key").addText((text) => {
      text.inputEl.type = "password";
      text.setValue(key).onChange((value) => { key = value.trim(); refresh(); });
    });
    const target = container.createDiv();
    const status = container.createDiv({ attr: { role: "status", "aria-live": "polite" } });
    const action = new Setting(container);
    let applyButton: ButtonComponent | undefined;
    action.addButton((button) => {
      applyButton = button;
      button.setButtonText("Apply connection").setCta().setDisabled(true).onClick(async () => {
        if (!validatedServer || applying || (vaults !== null && !selected)) return;
        const startedAt = revision;
        applying = true;
        button.setDisabled(true);
        try {
          const snapshot = selected;
          const name = snapshot?.name ?? normalizeName(manualName, "vault");
          const connection = { serverUrl: validatedServer, apiKey: key, vaultName: name, vaultId: snapshot?.id };
          const current = await listRemoteVaults(connection.serverUrl, connection.apiKey);
          if (startedAt !== revision) return;
          const match = current?.find((vault) => snapshot ? vault.id === snapshot.id : vault.name === name);
          if (snapshot && !match) throw new Error("Vault access changed. Refresh the vault list and select again.");
          const cursor = match?.cursor ?? await checkManualVault(connection.serverUrl, connection.apiKey, name);
          if (startedAt !== revision) return;
          if (match) connection.vaultId = match.id;
          if (await this.plugin.applyConnection(connection, cursor, match?.owner)) status.setText("Connection applied.");
        } catch (error) {
          status.setText(error instanceof Error ? error.message : "Could not apply the connection.");
        } finally {
          applying = false;
          updateApply();
        }
      });
    });
    action.addButton((button) => button.setButtonText("Refresh vaults").onClick(() => refresh(0)));
    function updateApply() {
      applyButton?.setDisabled(applying || !validatedServer || (vaults === null ? !manualName.trim() : !selected));
    }

    function refresh(delay = 350) {
      const current = ++revision;
      clearTimeout(loading);
      validatedServer = "";
      selected = undefined;
      target.empty();
      updateApply();
      status.setText(serverInput.trim() && key ? "Loading vaults…" : "Enter the server URL and API key to load vaults.");
      if (!serverInput.trim() || !key) return;
      loading = setTimeout(async () => {
        try {
          const server = normalizeServerUrl(serverInput);
          const result = await listRemoteVaults(server, key);
          if (current !== revision || !target.isConnected) return;
          vaults = result;
          validatedServer = server;
          target.empty();
          if (result === null) {
            status.setText("Vault discovery is unavailable. Enter the vault name.");
            new Setting(target).setName("Vault name").addText((text) => text.setValue(manualName)
              .onChange((value) => { manualName = value; revision++; updateApply(); }));
          } else if (result.length) {
            status.setText("");
            selected = result.find((vault) => saved.vaultId ? vault.id === saved.vaultId
              : vault.name === manualName && (!saved.vaultName.includes("/") || saved.vaultName.startsWith(`${vault.owner}/`)))
              ?? (result.length === 1 ? result[0] : undefined);
            new Setting(target).setName("Vault").addDropdown((list) => {
              list.addOption("", "Select a vault");
              for (const vault of result) list.addOption(vault.id, vault.name);
              list.setValue(selected?.id ?? "").onChange((id) => {
                selected = result.find((vault) => vault.id === id);
                revision++;
                updateApply();
              });
            });
          } else {
            status.setText("This API key has no vault access. Update it on the API keys page.");
          }
          updateApply();
        } catch (error) {
          if (current === revision) status.setText(error instanceof Error ? error.message : "Could not load vaults.");
        }
      }, delay);
    }
    refresh(0);
  }

}
