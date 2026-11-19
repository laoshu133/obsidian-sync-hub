import { NextResponse } from "next/server";
import { apiError, requireKeyVault } from "@/lib/api";
import { pull } from "@/lib/sync";

export async function GET(request: Request) {
  try {
    const { id: vaultId } = await requireKeyVault(request);
    const cursor = Number(new URL(request.url).searchParams.get("cursor") ?? 0);
    return NextResponse.json(await pull(vaultId, cursor));
  } catch (error) {
    return apiError(error);
  }
}
