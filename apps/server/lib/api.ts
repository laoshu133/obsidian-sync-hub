import { NextResponse } from "next/server";
import { normalizeVaultName } from "@sync-hub/protocol";

export function apiError(error: unknown): NextResponse {
  const message = error instanceof Error ? error.message : "Unexpected error";
  const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : message === "NOT_FOUND" ? 404 : 400;
  return NextResponse.json({ error: message }, { status });
}

export function vaultNameFrom(request: Request): string {
  return normalizeVaultName(new URL(request.url).searchParams.get("vault") ?? "");
}
