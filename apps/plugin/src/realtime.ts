export class RealtimeConnection {
  private socket?: WebSocket;
  private lastActivity = 0;
  private stopped = false;
  private connecting = false;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private recoveryTimer?: ReturnType<typeof setTimeout>;
  private attempts = 0;
  private disconnected = false;

  constructor(
    private readonly url: string,
    private readonly onChange: () => void,
    private readonly ticket: () => Promise<string>,
    private readonly log: (level: "info" | "error", message: string) => void,
  ) {}

  activity(): void {
    this.lastActivity = Date.now();
    this.connect();
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "activity" }));
  }

  poll(): void {
    this.activity();
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.recoveryTimer) clearTimeout(this.recoveryTimer);
    this.close();
  }

  private connect(): void {
    if (this.stopped || this.socket || this.connecting || this.retryTimer) return;
    this.connecting = true;
    void this.ticket().then((ticket) => {
      if (this.stopped) return;
      const url = new URL(this.url);
      url.searchParams.set("ticket", ticket);
      this.socket = new WebSocket(url.toString());
      this.socket.onopen = () => {
        if (!this.disconnected || this.stopped) return;
        this.recoveryTimer = setTimeout(() => {
          this.recoveryTimer = undefined;
          this.attempts = 0;
          this.disconnected = false;
          this.log("info", "Realtime notifications reconnected.");
        }, 5000);
      };
      this.socket.onmessage = (message) => {
        try { if (JSON.parse(message.data).type === "changed") this.onChange(); } catch { /* Invalid notifications are ignored; HTTP remains authoritative. */ }
      };
      this.socket.onclose = (event) => {
        this.socket = undefined;
        if (this.recoveryTimer) clearTimeout(this.recoveryTimer);
        this.recoveryTimer = undefined;
        if (this.stopped) return;
        this.logDisconnect(`Realtime notifications disconnected (WebSocket code ${event.code}). Retrying.`);
        const delay = Math.min(15000, 500 * 2 ** Math.min(this.attempts++, 5));
        this.retry(delay);
      };
    }).catch(() => {
      if (this.stopped || this.socket) return;
      this.logDisconnect("Could not connect to realtime notifications. Retrying.");
      this.retry(5000);
    }).finally(() => {
      this.connecting = false;
    });
  }

  private retry(delay: number) {
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.connect();
    }, delay);
  }

  private logDisconnect(message: string) {
    if (this.disconnected) return;
    this.disconnected = true;
    this.log("error", message);
  }

  private close(): void { this.socket?.close(); this.socket = undefined; }
}
