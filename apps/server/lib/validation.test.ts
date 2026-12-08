import { describe, expect, it } from "vitest";
import { parseExchange } from "./validation";

const event = { eventId: "one", deviceId: "test", sequence: 1, operation: "upsert", path: "note.md", kind: "text", payload: "dGVzdA==" };

describe("exchange validation", () => {
  it("normalizes event paths", () => {
    expect(parseExchange({ vaultName: "v", deviceId: "test", cursor: 0, events: [event] }).events[0]?.path).toBe("note.md");
  });

  it("rejects malformed events", () => {
    expect(() => parseExchange({ vaultName: "v", deviceId: "test", cursor: 0, events: [{ ...event, path: "../secret" }] })).toThrow();
    expect(() => parseExchange({ vaultName: "v", deviceId: "test", cursor: 0, events: [{ ...event, payload: undefined }] })).toThrow();
  });

  it("accepts an optional realtime connection status", () => {
    const request = { vault: "v", deviceId: "test", cursor: 0, events: [] };
    expect(parseExchange(request).realtimeConnected).toBeUndefined();
    expect(parseExchange({ ...request, realtimeConnected: true }).realtimeConnected).toBe(true);
    expect(parseExchange({ ...request, realtimeConnected: false }).realtimeConnected).toBe(false);
    for (const realtimeConnected of [null, 1, "true", {}]) {
      expect(() => parseExchange({ ...request, realtimeConnected })).toThrow("Invalid realtime connection status");
    }
  });
});
