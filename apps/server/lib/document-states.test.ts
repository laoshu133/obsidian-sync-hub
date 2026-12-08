import { LoroDoc } from "loro-crdt";
import { decodeBase64, encodeBase64, type SyncEvent } from "@sync-hub/protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentStates } from "./document-states";
import { vaultDocumentStates } from "./schema";
import type { VaultTransaction } from "./sync";
import { fileHistory, loadFileHistoryBefore, loadTextDocument, type loadVaultEvents } from "./vault-history";

vi.mock("./vault-history.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("./vault-history.js")>(),
  loadFileHistoryBefore: vi.fn(),
}));

type Event = Awaited<ReturnType<typeof loadVaultEvents>>[number];
type Row = typeof vaultDocumentStates.$inferInsert;
const historyReader = vi.mocked(loadFileHistoryBefore);

function fixture(legacy: Event[] = []) {
  const rows = new Map<string, Row>();
  // Each checkpoint read in these tests has a single eligible row unless a
  // test explicitly asks for a particular stored path.
  let selectedPath: string | undefined;
  const tx = {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => {
        const row = selectedPath && rows.get(selectedPath);
        return row ? [row] : [];
      } }) }),
    }),
    insert: () => ({
      values: (batch: Row[]) => ({ onConflictDoUpdate: async () => {
        for (const row of batch) rows.set(row.path, row);
      } }),
    }),
  } as unknown as VaultTransaction;
  historyReader.mockImplementation(async (_tx, _vault, path, cursor) => fileHistory(legacy.filter((event) => event.cursor < cursor), path));
  return {
    rows,
    batch: (lookupPath?: string) => {
      selectedPath = lookupPath;
      return new DocumentStates(tx, "vault");
    },
  };
}

const change = (path: string, operation: SyncEvent["operation"], extra: Partial<SyncEvent> = {}): SyncEvent =>
  ({ eventId: path, path, operation, deviceId: "test", sequence: 1, ...extra });

function stored(event: SyncEvent, cursor: number): Event {
  return {
    ...event, vaultId: "vault", cursor, createdAt: new Date(0), oldPath: event.oldPath ?? null,
    kind: event.kind ?? null, payload: event.payload ?? null, size: null, mtime: null, initialize: 0,
  };
}

function textState(row: Row) {
  return LoroDoc.fromSnapshot(decodeBase64(row.loroSnapshot)).getText("content").toString();
}

function payloads() {
  const doc = new LoroDoc();
  doc.getText("content").insert(0, "one");
  const first = encodeBase64(doc.export({ mode: "update" }));
  let from = doc.oplogVersion();
  doc.getText("content").insert(3, " two");
  const second = encodeBase64(doc.export({ mode: "update", from }));
  from = doc.oplogVersion();
  doc.getText("content").insert(7, " three");
  const third = encodeBase64(doc.export({ mode: "update", from }));
  return { first, second, third };
}

beforeEach(() => historyReader.mockReset());

describe("materialized Loro document states", () => {
  it("resumes an existing checkpoint and retains pending changes across batches", async () => {
    const { rows, batch } = fixture();
    const { first, second, third } = payloads();
    const note = change("note.md", "upsert", { kind: "text" });
    let state = batch();
    expect(await state.apply(note, 1, first)).toBe("one");
    await state.flush();
    state = batch(note.path);
    expect(await state.apply(note, 2, third)).toBe("one");
    await state.flush();
    expect(rows.get(note.path)?.pendingUpdates).toBeTruthy();
    state = batch(note.path);
    expect(await state.apply(note, 3, second)).toBe("one two three");
    await state.flush();
    expect(rows.get(note.path)).toMatchObject({ firstTextPayload: first, pendingUpdates: null });
    expect(historyReader).toHaveBeenCalledTimes(1);
  });

  it("matches legacy replay through deletion, recreation, rename over a destination and path reuse", async () => {
    const { first, second, third } = payloads();
    const text = (path: string, payload: string, initialize = false) => change(path, "upsert", { kind: "text", payload, initialize });
    const otherDoc = new LoroDoc();
    otherDoc.getText("content").insert(0, "unrelated");
    const unrelated = encodeBase64(otherDoc.export({ mode: "update" }));
    const legacy = [stored(text("source.md", first), 1), stored(text("destination.md", unrelated), 2)];
    const { rows, batch } = fixture(legacy);
    const state = batch();
    const pending = [
      change("source.md", "delete"),
      text("source.md", unrelated, true),
      text("source.md", second),
      change("destination.md", "rename", { oldPath: "source.md" }),
      text("destination.md", third),
      text("source.md", unrelated, true),
    ];
    const replay = [...legacy];
    for (const [index, event] of pending.entries()) {
      const cursor = index + 3;
      let payload = event.payload;
      if (event.initialize) {
        const prior = fileHistory(replay, event.path).find((item) => item.operation === "upsert" && item.kind === "text");
        const original = await state.initialPayload(event.path, cursor);
        expect(original ?? undefined).toBe(prior?.payload);
        payload = original || payload;
      }
      const content = await state.apply(event, cursor, payload);
      replay.push(stored({ ...event, payload }, cursor));
      if (event.kind === "text") expect(content).toBe(loadTextDocument(fileHistory(replay, event.path)).getText("content").toString());
    }
    await state.flush();
    expect(textState(rows.get("source.md")!)).toBe("unrelated");
    expect(textState(rows.get("destination.md")!)).toBe("one two three");
    expect(rows.get("destination.md")?.firstTextPayload).toBe(first);
    expect(historyReader).toHaveBeenCalledTimes(1);
  });
});
