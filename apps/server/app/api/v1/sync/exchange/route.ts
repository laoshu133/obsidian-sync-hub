import { NextResponse } from "next/server";
import { apiError, vaultNameFrom } from "@/lib/api";
import { requestKey, verifyToken } from "@/lib/api-auth";
import { exchange } from "@/lib/sync";
import { parseExchange } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const vaultId = vaultNameFrom(request);
    if (!await verifyToken(requestKey(request), vaultId)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    return NextResponse.json(await exchange(vaultId, parseExchange(await request.json())));
  } catch (error) {
    return apiError(error);
  }
}
