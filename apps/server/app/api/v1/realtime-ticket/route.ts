import { NextResponse } from "next/server";
import { normalizeVaultName } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { requestKey, verifyToken } from "@/lib/api-auth";
import { createRealtimeTicket } from "@/lib/realtime-ticket";

export async function GET(request: Request) {
  try {
    const vaultName = normalizeVaultName(new URL(request.url).searchParams.get("vault") ?? "");
    const key = requestKey(request);
    if (!await verifyToken(key, vaultName)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    return NextResponse.json({ ticket: createRealtimeTicket(vaultName, key.slice(0, 16)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
