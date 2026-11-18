import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { snapshots } from "@/lib/schema";
import { fileHistory, loadVaultEvents } from "@/lib/vault-history";
import { assertVaultAccess } from "@/lib/vault";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const url = new URL(request.url);
    const path = url.searchParams.get("path") ?? "";
    const commit = url.searchParams.get("commit") ?? "";
    const [snapshot] = await getDb().select().from(snapshots).where(and(eq(snapshots.vaultName, id), eq(snapshots.version, commit))).limit(1);
    if (!snapshot || snapshot.content === null || (snapshot.path !== path &&
      !fileHistory(await loadVaultEvents(getDb(), id), path).some((event) => event.eventId === commit))) throw new Error("NOT_FOUND");
    return NextResponse.json({ content: snapshot.content });
  } catch (error) { return apiError(error); }
}
