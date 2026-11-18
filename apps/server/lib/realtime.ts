import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { verifyToken } from "./api-auth.js";
import { pull } from "./sync.js";
import { currentUser } from "./session.js";
import { verifyRealtimeTicket } from "./realtime-ticket.js";

export function attachRealtimeSync(server: Server): void {
  const sockets = new Map<string, Set<WebSocket>>();
  const activity = new Map<string, number>();
  const wss = new WebSocketServer({ noServer: true });
  const notify = (vaultName: string) => {
    for (const socket of sockets.get(vaultName) ?? []) {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "changed", vaultName }));
    }
  };
  (globalThis as unknown as { syncHubNotify?: typeof notify }).syncHubNotify = notify;

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/v1/realtime") return socket.destroy();
    const vaultName = url.searchParams.get("vault") ?? url.searchParams.get("vaultName") ?? "";
    const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const ticket = url.searchParams.get("ticket") ?? "";
    void Promise.resolve(ticket ? verifyRealtimeTicket(ticket, vaultName) : token ? verifyToken(token, vaultName) : currentUser(request.headers.cookie ?? "", vaultName)).then((user) => {
      if (!user) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        return socket.destroy();
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        const peers = sockets.get(vaultName) ?? new Set<WebSocket>();
        peers.add(ws);
        sockets.set(vaultName, peers);
        ws.on("close", () => peers.delete(ws));
        ws.on("message", async (data) => {
          try {
            const message = JSON.parse(data.toString());
            if (message.type === "activity") {
              activity.set(vaultName, Date.now());
              return;
            }
            if (message.type === "pull") ws.send(JSON.stringify({ type: "events", ...(await pull(vaultName, message.cursor)) }));
          } catch {
            ws.send(JSON.stringify({ type: "error", error: "Invalid realtime request" }));
          }
        });
        ws.send(JSON.stringify({ type: "ready", vaultName }));
      });
    }).catch(() => socket.destroy());
  });
}
