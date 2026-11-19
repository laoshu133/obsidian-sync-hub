import { NextResponse } from "next/server";
import { requestKey, resolveKeyVault } from "./api-auth";

export function apiError(error: unknown): NextResponse {
  const message = error instanceof Error ? error.message : "Unexpected error";
  if (message === "SYNC_HISTORY_CHANGED") {
    return NextResponse.json({ code: message, error: "The remote vault history changed. Check the connection before syncing." }, { status: 409 });
  }
  const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : message === "NOT_FOUND" ? 404 : 400;
  return NextResponse.json({ error: message }, { status });
}

export async function requireKeyVault(request: Request) {
  const selector = new URL(request.url).searchParams.get("vault") ?? "";
  const vault = await resolveKeyVault(requestKey(request), selector);
  if (!vault) throw new Error("UNAUTHORIZED");
  return vault;
}
