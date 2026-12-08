import { MAX_BATCH_EVENTS, MAX_EVENT_BYTES, normalizeVaultPath, type ExchangeRequest } from "@sync-hub/protocol";

export function parseExchange(value: unknown): ExchangeRequest {
  if (!value || typeof value !== "object") throw new Error("Invalid exchange body");
  const body = value as ExchangeRequest;
  if (!body.deviceId || !Number.isInteger(body.cursor) || body.cursor < 0 || !Array.isArray(body.events)) {
    throw new Error("Invalid exchange fields");
  }
  if (body.cursorEventId !== undefined && (typeof body.cursorEventId !== "string" || !body.cursorEventId || body.cursor === 0)) throw new Error("Invalid sync checkpoint");
  if (body.expectEmpty !== undefined && typeof body.expectEmpty !== "boolean") throw new Error("Invalid empty Vault check");
  if (body.realtimeConnected !== undefined && typeof body.realtimeConnected !== "boolean") throw new Error("Invalid realtime connection status");
  if (body.events.length > MAX_BATCH_EVENTS) throw new Error("Too many events");
  for (const event of body.events) {
    if (!event.eventId || !event.deviceId || !Number.isInteger(event.sequence) || event.sequence < 1) throw new Error("Invalid event identity");
    event.path = normalizeVaultPath(event.path);
    if (event.oldPath) event.oldPath = normalizeVaultPath(event.oldPath);
    if (event.operation === "upsert" && (!event.kind || !event.payload)) throw new Error("Missing event payload");
    if (event.payload && Buffer.byteLength(event.payload, "base64") > MAX_EVENT_BYTES) throw new Error("Event too large");
  }
  return body;
}
