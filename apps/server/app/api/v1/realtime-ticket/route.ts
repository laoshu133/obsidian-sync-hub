import { NextResponse } from "next/server";
import { apiError, requireKeyVault } from "@/lib/api";
import { requestKey } from "@/lib/api-auth";
import { createRealtimeTicket } from "@/lib/realtime-ticket";

export async function GET(request: Request) {
  try {
    const { id: vaultId, username } = await requireKeyVault(request);
    const selector = new URL(request.url).searchParams.get("vault")!;
    const ticket = createRealtimeTicket({ vaultId, username, selector, prefix: requestKey(request).slice(0, 16) });
    return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
