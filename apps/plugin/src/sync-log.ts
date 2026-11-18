import { ItemView, setIcon, setTooltip, type WorkspaceLeaf } from "obsidian";

export const SYNC_LOG_VIEW = "obsidian-sync-hub-log";
const MAX_ENTRIES = 200;

interface LogEntry {
  time: Date;
  level: "info" | "error";
  message: string;
}

export class SyncLog {
  private readonly entries: LogEntry[] = [];
  private readonly listeners = new Set<() => void>();

  get recent(): readonly LogEntry[] { return this.entries; }

  write(level: LogEntry["level"], message: string) {
    this.entries.unshift({ time: new Date(), level, message });
    if (this.entries.length > MAX_ENTRIES) this.entries.pop();
    this.notify();
  }

  clear() {
    this.entries.length = 0;
    this.notify();
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }
}

export class SyncLogView extends ItemView {
  private unsubscribe?: () => void;

  constructor(leaf: WorkspaceLeaf, private readonly log: SyncLog) { super(leaf); }

  getViewType() { return SYNC_LOG_VIEW; }
  getDisplayText() { return "Sync Hub log"; }
  getIcon() { return "scroll-text"; }

  async onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sync-hub-log");
    const toolbar = this.contentEl.createDiv({ cls: "sync-hub-log-toolbar" });
    const filter = toolbar.createEl("select", { cls: "dropdown", attr: { "aria-label": "Filter sync log" } });
    filter.createEl("option", { value: "all", text: "All events" });
    filter.createEl("option", { value: "error", text: "Errors only" });
    const clear = toolbar.createEl("button", {
      cls: "clickable-icon",
      attr: { type: "button", "aria-label": "Clear all log entries" },
    });
    setIcon(clear, "trash-2");
    setTooltip(clear, "Clear all log entries");
    const empty = this.contentEl.createEl("p", { cls: "sync-hub-log-empty" });
    const list = this.contentEl.createEl("ol", { cls: "sync-hub-log-entries", attr: { "aria-label": "Sync log entries" } });
    const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "medium" });

    const render = () => {
      list.empty();
      clear.disabled = this.log.recent.length === 0;
      const errorsOnly = filter.value === "error";
      const entries = errorsOnly ? this.log.recent.filter((entry) => entry.level === "error") : this.log.recent;
      empty.hidden = entries.length > 0;
      empty.setText(errorsOnly ? "No sync errors recorded." : "No sync events recorded.");
      for (const entry of entries) {
        const row = list.createEl("li", { cls: "sync-hub-log-entry" });
        const meta = row.createDiv({ cls: "sync-hub-log-meta" });
        meta.createEl("time", { text: dateFormat.format(entry.time), attr: { datetime: entry.time.toISOString() } });
        const level = meta.createSpan({ text: entry.level === "error" ? "Error" : "Info" });
        if (entry.level === "error") level.addClass("sync-hub-log-error");
        row.createDiv({ text: entry.message });
      }
    };
    filter.addEventListener("change", render);
    clear.addEventListener("click", () => this.log.clear());
    this.unsubscribe = this.log.subscribe(render);
    render();
  }

  async onClose() {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.contentEl.empty();
  }
}
