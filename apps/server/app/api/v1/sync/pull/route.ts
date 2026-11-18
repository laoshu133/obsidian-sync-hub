import { NextResponse } from "next/server";
import { apiError, vaultNameFrom } from "@/lib/api";
import { requestKey, verifyToken } from "@/lib/api-auth";
import { pull } from "@/lib/sync";

export async function GET(request: Request) {
  try {
    const vaultId = vaultNameFrom(request);
    if (!await verifyToken(requestKey(request), vaultId)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    const cursor = Number(new URL(request.url).searchParams.get("cursor") ?? 0);
    return NextResponse.json(await pull(vaultId, cursor));
  } catch (error) {
    return apiError(error);
  }
}
