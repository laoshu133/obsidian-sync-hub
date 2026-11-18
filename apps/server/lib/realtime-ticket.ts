import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string { return process.env.REALTIME_SECRET ?? process.env.BOOTSTRAP_PASSWORD ?? "local-development"; }
export function createRealtimeTicket(vaultName: string): string {
  const expires = Date.now() + 60_000;
  const payload = `${vaultName}.${expires}`;
  return `${expires}.${createHmac("sha256", secret()).update(payload).digest("base64url")}`;
}
export function verifyRealtimeTicket(ticket: string, vaultName: string): boolean {
  const [rawExpiry, signature] = ticket.split(".");
  const expires = Number(rawExpiry);
  if (!expires || expires < Date.now() || !signature) return false;
  const expected = createHmac("sha256", secret()).update(`${vaultName}.${expires}`).digest("base64url");
  return signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
