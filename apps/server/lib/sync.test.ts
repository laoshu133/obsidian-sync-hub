import { beforeEach, describe, expect, it, vi } from "vitest";
import { exchange, pull } from "./sync";
import { syncEvents, vaults } from "./schema";

const db = vi.hoisted(() => ({ select: vi.fn(), transaction: vi.fn() }));
vi.mock("./db.js", () => ({ getDb: () => db }));

const request = { vault: "vault", deviceId: "test", cursor: 0, events: [] };
const change = {
  vaultId: "vault", eventId: "stored", cursor: 1, path: "note.md", operation: "delete",
  deviceId: "test", sequence: 1, createdAt: new Date(0), initialize: 0,
};

function fixture(nextCursor = 1, page: typeof change[] = [], checkpoint = "stored") {
  db.select.mockImplementation((fields?: object) => ({
    from(table: unknown) {
      return { where: () => ({
        limit: () => Promise.resolve(table === vaults ? [{ nextCursor }] : [{ eventId: checkpoint }]),
        orderBy: () => ({ limit: () => Promise.resolve(fields ? [] : page) }),
      }) };
    },
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  fixture();
});

describe("sync polling", () => {
  it.each([[true, 60_000], [false, 15_000], [undefined, 15_000]])(
    "uses a read-only empty exchange with realtimeConnected=%s", async (realtimeConnected, pollAfterMs) => {
      await expect(exchange("vault", { ...request, realtimeConnected }))
        .resolves.toMatchObject({ events: [], accepted: [], cursor: 0, pollAfterMs });
      expect(db.transaction).not.toHaveBeenCalled();
    },
  );

  it("preserves cursor-ahead, expect-empty and checkpoint checks on the read path", async () => {
    fixture(3);
    await expect(exchange("vault", { ...request, cursor: 3, expectEmpty: true }))
      .rejects.toThrow("Device cursor is ahead of this server. Check the vault and server backup.");
    await expect(exchange("vault", { ...request, expectEmpty: true })).rejects.toThrow("SYNC_HISTORY_CHANGED");
    await expect(exchange("vault", { ...request, cursor: 1, cursorEventId: "different" })).rejects.toThrow("SYNC_HISTORY_CHANGED");
    await expect(exchange("vault", { ...request, cursor: 1, cursorEventId: "stored" }))
      .resolves.toMatchObject({ cursor: 1, cursorEventId: "stored" });
    expect(db.transaction).not.toHaveBeenCalled();
    expect(db.select).toHaveBeenCalledWith({ eventId: syncEvents.eventId });
  });

  it("uses the fast interval when there are fresh events or accepted writes", async () => {
    fixture(2, [change]);
    await expect(exchange("vault", { ...request, realtimeConnected: true }))
      .resolves.toMatchObject({ events: [{ eventId: "stored" }], cursor: 1, pollAfterMs: 250 });
    fixture();
    await expect(pull("vault", 0, ["accepted"], [], true)).resolves.toMatchObject({ pollAfterMs: 250 });
  });
});
