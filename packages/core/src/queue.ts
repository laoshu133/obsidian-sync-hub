import type { SyncEvent } from "@sync-hub/protocol";

export interface OutboxStorage {
  load(): Promise<SyncEvent[]>;
  save(events: SyncEvent[]): Promise<void>;
}

export class Outbox {
  private events: SyncEvent[] = [];
  private writing = Promise.resolve();

  constructor(private readonly storage: OutboxStorage) {}

  async restore(): Promise<void> {
    this.events = await this.storage.load();
  }

  async enqueue(event: SyncEvent): Promise<void> {
    if (this.events.some((item) => item.eventId === event.eventId)) return;
    this.events.push(event);
    await this.persist();
  }

  pending(limit = 100): SyncEvent[] {
    return this.events.slice(0, limit);
  }

  async acknowledge(eventIds: Iterable<string>): Promise<void> {
    const ids = new Set(eventIds);
    this.events = this.events.filter((event) => !ids.has(event.eventId));
    await this.persist();
  }

  private persist(): Promise<void> {
    this.writing = this.writing.then(() => this.storage.save(this.events));
    return this.writing;
  }
}
