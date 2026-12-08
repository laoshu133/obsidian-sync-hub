import { expect, it, vi } from "vitest";
import type { SyncEvent } from "@sync-hub/protocol";
import { Outbox } from "./queue";

it("persists acknowledgements only when they remove queued events", async () => {
  const event: SyncEvent = { eventId: "event", deviceId: "device", sequence: 1, operation: "delete", path: "note.md" };
  const save = vi.fn(async (_events: SyncEvent[]) => {});
  const outbox = new Outbox({ load: async () => [event], save });
  await outbox.restore();

  await outbox.acknowledge([]);
  await outbox.acknowledge(["unknown"]);
  expect(save).not.toHaveBeenCalled();
  expect(outbox.pending()).toEqual([event]);

  await outbox.acknowledge(["event"]);
  await outbox.acknowledge(["event"]);
  expect(save).toHaveBeenCalledExactlyOnceWith([]);
});
