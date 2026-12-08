import type { IncomingMessage, Server } from "node:http";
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
  canReceiveNotification: () => Promise<boolean>;
  alive: boolean;
}

const HEARTBEAT_INTERVAL = 30_000;
const NOTIFICATION_ACCESS_TTL = 30_000;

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

export function attachRealtimeSync(server: Server) {
  const sockets = new Map<string, Map<WebSocket, Peer>>();
  const wss = new WebSocketServer({ noServer: true });
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const stopHeartbeat = () => {
    clearInterval(heartbeat);
    heartbeat = undefined;
  };
  const pingPeers = () => {
    for (const peers of sockets.values()) {
      for (const [ws, peer] of peers) {
        if (!peer.alive) ws.terminate();
        else if (ws.readyState === WebSocket.OPEN) {
          peer.alive = false;
          ws.ping();
        }
      }
    }
  };
  const notify = (vaultId: string) => {
    for (const [socket, { canReceiveNotification, selector }] of sockets.get(vaultId) ?? []) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      void canReceiveNotification().then((allowed) => {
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
  server.once("close", () => {
    stopHeartbeat();
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    if (realtime.syncHubNotify === notify) {
      delete realtime.syncHubNotify;
      delete realtime.syncHubDisconnectAccount;
      delete realtime.syncHubDisconnectKey;
      delete realtime.syncHubDisconnectVault;
    }
  });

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
        let notificationAccess = Promise.resolve(true);
        let recheckAfter = Date.now() + NOTIFICATION_ACCESS_TTL;
        const peer: Peer = {
          username, prefix, selector, alive: true,
          canReceiveNotification: () => {
            const now = Date.now();
            if (now >= recheckAfter) {
              notificationAccess = canAccess();
              recheckAfter = now + NOTIFICATION_ACCESS_TTL;
            }
            return notificationAccess;
          },
        };
        peers.set(ws, peer);
        sockets.set(vaultId, peers);
        if (!heartbeat) {
          heartbeat = setInterval(pingPeers, HEARTBEAT_INTERVAL);
          heartbeat.unref();
        }
        ws.on("pong", () => { peer.alive = true; });
        ws.on("error", () => ws.close());
        ws.on("close", () => {
          peers.delete(ws);
          if (!peers.size) sockets.delete(vaultId);
          if (!sockets.size) stopHeartbeat();
        });
        ws.on("message", async (data) => {
          try {
            const message = JSON.parse(data.toString());
            if (message.type === "activity") return;
            if (message.type !== "pull" || !Number.isSafeInteger(message.cursor) || message.cursor < 0) {
              throw new Error("Invalid realtime request");
            }
            if (!await canAccess()) return ws.close(1008, "Access revoked");
            const response = await pull(vaultId, message.cursor, [], [], true);
            if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "events", ...response }));
          } catch {
            ws.send(JSON.stringify({ type: "error", error: "Invalid realtime request" }));
          }
        });
        ws.send(JSON.stringify({ type: "ready", vaultName: selector }));
      });
    }).catch(() => socket.destroy());
  };
}
