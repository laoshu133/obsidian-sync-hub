import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, WebSocket } from "ws";
import { hasKeyAccess, resolveKeyVault } from "./api-auth.js";
import { pull } from "./sync.js";
import { resolveSessionVault } from "./session.js";
import { consumeRealtimeTicket } from "./realtime-ticket.js";

interface Peer {
  username: string;
  selector: string;
  prefix?: string;
  canAccess: () => Promise<boolean>;
}

async function resolveAccess(request: IncomingMessage, selector: string) {
  const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
  const protocol = request.headers["sec-websocket-protocol"]?.split(",").map((item) => item.trim())
    .find((item) => item.startsWith("sync-hub."));
  // Older clients still send the short-lived, single-use ticket in the query.
  const ticket = protocol?.slice("sync-hub.".length) ?? new URL(request.url ?? "/", "http://localhost").searchParams.get("ticket");
  if (ticket) {
    const access = consumeRealtimeTicket(ticket, selector);
    if (!access || !await hasKeyAccess(access.prefix, access.vaultId)) return;
    return access;
  }
  const vault = token ? await resolveKeyVault(token, selector) : await resolveSessionVault(request.headers.cookie ?? "", selector);
  if (vault) return { vaultId: vault.id, username: vault.username, prefix: token ? token.slice(0, 16) : undefined };
}

export function attachRealtimeSync() {
  const sockets = new Map<string, Map<WebSocket, Peer>>();
  const wss = new WebSocketServer({ noServer: true });
  const notify = (vaultId: string) => {
    for (const [socket, { canAccess, selector }] of sockets.get(vaultId) ?? []) {
      void canAccess().then((allowed) => {
        if (!allowed) socket.close(1008, "Access revoked");
        else if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "changed", vaultName: selector }));
      }).catch(() => socket.close(1011, "Could not check access"));
    }
  };
  const closeMatching = (match: (peer: Peer, vaultId: string) => boolean) => {
    for (const [vaultId, peers] of sockets) {
      for (const [ws, peer] of peers) if (match(peer, vaultId)) ws.close(1008, "Access revoked");
    }
  };
  const realtime = globalThis as typeof globalThis & {
    syncHubNotify?: typeof notify;
    syncHubDisconnectAccount?: (username: string) => void;
    syncHubDisconnectKey?: (prefix: string, vaultIds?: string[]) => void;
    syncHubDisconnectVault?: (vaultId: string) => void;
  };
  realtime.syncHubNotify = notify;
  realtime.syncHubDisconnectAccount = (username) => closeMatching((peer) => peer.username === username);
  realtime.syncHubDisconnectKey = (prefix, vaultIds) =>
    closeMatching((peer, vaultId) => peer.prefix === prefix && (!vaultIds || vaultIds.includes(vaultId)));
  realtime.syncHubDisconnectVault = (deletedId) => closeMatching((_peer, vaultId) => vaultId === deletedId);

  return (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const selector = url.searchParams.get("vault") ?? url.searchParams.get("vaultName") ?? "";
    void resolveAccess(request, selector).then((access) => {
      if (!access) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        return socket.destroy();
      }
      const { vaultId, username, prefix } = access;
      const canAccess = prefix ? () => hasKeyAccess(prefix, vaultId)
        : async () => (await resolveSessionVault(request.headers.cookie ?? "", vaultId))?.id === vaultId;
      wss.handleUpgrade(request, socket, head, (ws) => {
        const peers = sockets.get(vaultId) ?? new Map<WebSocket, Peer>();
        peers.set(ws, { username, prefix, selector, canAccess });
        sockets.set(vaultId, peers);
        ws.on("error", () => ws.close());
        ws.on("close", () => {
          peers.delete(ws);
          if (!peers.size) sockets.delete(vaultId);
        });
        ws.on("message", async (data) => {
          try {
            const message = JSON.parse(data.toString());
            if (message.type === "activity") return;
            if (message.type !== "pull" || !Number.isSafeInteger(message.cursor) || message.cursor < 0) {
              throw new Error("Invalid realtime request");
            }
            if (!await canAccess()) return ws.close(1008, "Access revoked");
            ws.send(JSON.stringify({ type: "events", ...(await pull(vaultId, message.cursor)) }));
          } catch {
            ws.send(JSON.stringify({ type: "error", error: "Invalid realtime request" }));
          }
        });
        ws.send(JSON.stringify({ type: "ready", vaultName: selector }));
      });
    }).catch(() => socket.destroy());
  };
}
