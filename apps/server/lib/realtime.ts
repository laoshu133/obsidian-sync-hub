import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, WebSocket } from "ws";
import { hasKeyAccess, verifyToken } from "./api-auth.js";
import { pull } from "./sync.js";
import { currentUser } from "./session.js";
import { consumeRealtimeTicket } from "./realtime-ticket.js";

type CanAccess = () => Promise<boolean>;

export function attachRealtimeSync() {
  const sockets = new Map<string, Map<WebSocket, CanAccess>>();
  const wss = new WebSocketServer({ noServer: true });
  const notify = (vaultName: string) => {
    for (const [socket, canAccess] of sockets.get(vaultName) ?? []) {
      void canAccess().then((allowed) => {
        if (!allowed) socket.close(1008, "Access revoked");
        else if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "changed", vaultName }));
      }).catch(() => socket.close(1011, "Could not check access"));
    }
  };
  (globalThis as unknown as { syncHubNotify?: typeof notify }).syncHubNotify = notify;
  (globalThis as unknown as { syncHubDisconnectAccount?: (username: string) => void }).syncHubDisconnectAccount = (username) => {
    for (const [vault, peers] of sockets) {
      if (!vault.startsWith(`${username}/`)) continue;
      for (const ws of peers.keys()) ws.close(1008, "Access revoked");
    }
  };

  return (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const vaultName = url.searchParams.get("vault") ?? url.searchParams.get("vaultName") ?? "";
    const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const protocol = request.headers["sec-websocket-protocol"]?.split(",").map((item) => item.trim())
      .find((item) => item.startsWith("sync-hub."));
    // Older Obsidian builds still send the short-lived, single-use ticket in the query.
    const ticket = protocol?.slice("sync-hub.".length) ?? url.searchParams.get("ticket");
    const prefix = ticket ? consumeRealtimeTicket(ticket, vaultName) : undefined;
    const canAccess: CanAccess = ticket ? async () => Boolean(prefix && await hasKeyAccess(prefix, vaultName))
      : token ? () => verifyToken(token, vaultName)
      : () => currentUser(request.headers.cookie ?? "", vaultName);

    void canAccess().then((allowed) => {
      if (!allowed) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        return socket.destroy();
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        const peers = sockets.get(vaultName) ?? new Map<WebSocket, CanAccess>();
        peers.set(ws, canAccess);
        sockets.set(vaultName, peers);
        ws.on("error", () => ws.close());
        ws.on("close", () => {
          peers.delete(ws);
          if (!peers.size) sockets.delete(vaultName);
        });
        ws.on("message", async (data) => {
          try {
            const message = JSON.parse(data.toString());
            if (message.type === "activity") return;
            if (message.type !== "pull" || !Number.isSafeInteger(message.cursor) || message.cursor < 0) {
              throw new Error("Invalid realtime request");
            }
            if (!await canAccess()) return ws.close(1008, "Access revoked");
            ws.send(JSON.stringify({ type: "events", ...(await pull(vaultName, message.cursor)) }));
          } catch {
            ws.send(JSON.stringify({ type: "error", error: "Invalid realtime request" }));
          }
        });
        ws.send(JSON.stringify({ type: "ready", vaultName }));
      });
    }).catch(() => socket.destroy());
  };
}
