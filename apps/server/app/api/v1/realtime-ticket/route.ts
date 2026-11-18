import { NextResponse } from "next/server";
import { normalizeVaultName } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { verifyApiKey } from "@/lib/auth";
import { createRealtimeTicket } from "@/lib/realtime-ticket";

export async function GET(request: Request) {
  try {
    const vaultName = normalizeVaultName(new URL(request.url).searchParams.get("vault") ?? "");
    if (!await verifyApiKey(request, vaultName)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    return NextResponse.json({ ticket: createRealtimeTicket(vaultName) });
  } catch (error) { return apiError(error); }
}
