import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { snapshots } from "@/lib/schema";
import { restoreVaultVersion } from "@/lib/edit";
import { fileHistory, loadVaultEvents } from "@/lib/vault-history";
import { assertVaultAccess } from "@/lib/vault";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const db = getDb();
    const path = new URL(request.url).searchParams.get("path");
    const versions = path ? fileHistory(await loadVaultEvents(db, id), path).map((event) => event.eventId) : null;
    if (versions?.length === 0) return NextResponse.json({ items: [] });
    const items = await db.select({
      id: snapshots.version, path: snapshots.path, version: snapshots.version,
      blobHash: snapshots.blobHash, createdAt: snapshots.createdAt,
    }).from(snapshots).where(and(eq(snapshots.vaultName, id), versions ? inArray(snapshots.version, versions) : undefined))
      .orderBy(desc(snapshots.createdAt)).limit(200);
    return NextResponse.json({ items });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const { snapshotId } = await request.json();
    if (typeof snapshotId !== "string") throw new Error("Snapshot ID is required");
    return NextResponse.json({ restored: await restoreVaultVersion(id, snapshotId) });
  } catch (error) { return apiError(error); }
}
