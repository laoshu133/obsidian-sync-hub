import { NextResponse } from "next/server";
import { apiError, requireKeyVault } from "@/lib/api";
import { exchange } from "@/lib/sync";
import { parseExchange } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { id: vaultId } = await requireKeyVault(request);
    return NextResponse.json(await exchange(vaultId, parseExchange(await request.json())));
  } catch (error) {
    return apiError(error);
  }
}
