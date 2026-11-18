import { randomBytes } from "node:crypto";

interface Ticket {
  prefix: string;
  vault: string;
  expires: number;
}

const globals = globalThis as typeof globalThis & { syncHubTickets?: Map<string, Ticket> };
const tickets = globals.syncHubTickets ??= new Map<string, Ticket>();

export function createRealtimeTicket(vault: string, prefix: string): string {
  const now = Date.now();
  for (const [token, ticket] of tickets) if (ticket.expires < now) tickets.delete(token);
  const token = randomBytes(32).toString("base64url");
  tickets.set(token, { prefix, vault, expires: now + 60_000 });
  return token;
}

export function consumeRealtimeTicket(token: string, vault: string): string | undefined {
  const ticket = tickets.get(token);
  if (!ticket || ticket.vault !== vault) return;
  tickets.delete(token);
  if (ticket.expires >= Date.now()) return ticket.prefix;
}
