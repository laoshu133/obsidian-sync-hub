export type SyncState = "synced" | "pending" | "syncing" | "offline" | "error";

export class AutoSync {
  private timer?: ReturnType<typeof setTimeout>;
  private running = false;
  private queued?: string;
  private current?: string;
  private stopped = false;

  constructor(
    private readonly send: (content: string) => Promise<void>,
    private readonly status: (state: SyncState) => void,
    private readonly delay = 350,
  ) {}

  change(content: string): void {
    this.current = content;
    this.queued = content;
    this.status("pending");
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    if (this.stopped) return;
    if (this.running) {
      while (this.running && !this.stopped) await new Promise((resolve) => setTimeout(resolve, 10));
      if (this.stopped) return;
    }
    this.running = true;
    this.status("syncing");
    try {
      while (this.queued !== undefined) {
        const next = this.queued;
        this.queued = undefined;
        await this.send(next);
      }
      this.status("synced");
    } catch {
      this.status(navigator.onLine ? "error" : "offline");
      if (!this.stopped && this.current !== undefined) this.timer = setTimeout(() => void this.flush(), 2000);
    } finally {
      this.running = false;
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
