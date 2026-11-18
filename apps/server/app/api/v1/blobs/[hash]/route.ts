import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, vaultNameFrom } from "@/lib/api";
import { requestKey, verifyToken } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { blobs, syncEvents } from "@/lib/schema";
import { and, eq } from "drizzle-orm";

type Context = { params: Promise<{ hash: string }> };

export async function PUT(request: Request, context: Context) {
  try {
    const vaultId = vaultNameFrom(request);
    if (!await verifyToken(requestKey(request), vaultId)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    const { hash } = await context.params;
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > 50 * 1024 * 1024) throw new Error("Attachment exceeds 50 MB");
    if (createHash("sha256").update(bytes).digest("hex") !== hash) return NextResponse.json({ error: "Content hash mismatch" }, { status: 400 });
    await getDb().insert(blobs).values({ hash, content: bytes.toString("base64"), size: bytes.length }).onConflictDoNothing();
    return NextResponse.json({ hash, size: bytes.length });
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(request: Request, context: Context) {
  try {
    const vaultId = vaultNameFrom(request);
    if (!await verifyToken(requestKey(request), vaultId)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    const { hash } = await context.params;
    const [reference] = await getDb().select({ path: syncEvents.path }).from(syncEvents)
      .where(and(eq(syncEvents.vaultName, vaultId), eq(syncEvents.kind, "binary"), eq(syncEvents.payload, hash))).limit(1);
    if (!reference) throw new Error("NOT_FOUND");
    const [blob] = await getDb().select().from(blobs).where(eq(blobs.hash, hash)).limit(1);
    if (!blob) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return new NextResponse(Buffer.from(blob.content, "base64"), { headers: { "Content-Type": "application/octet-stream", "X-Content-SHA256": hash } });
  } catch (error) {
    return apiError(error);
  }
}

export async function HEAD(request: Request, context: Context) {
  try {
    const vaultId = vaultNameFrom(request);
    if (!await verifyToken(requestKey(request), vaultId)) return new NextResponse(null, { status: 401 });
    const { hash } = await context.params;
    const [blob] = await getDb().select({ size: blobs.size }).from(blobs)
      .innerJoin(syncEvents, eq(syncEvents.payload, blobs.hash))
      .where(and(eq(blobs.hash, hash), eq(syncEvents.vaultName, vaultId), eq(syncEvents.kind, "binary"))).limit(1);
    return new NextResponse(null, { status: blob ? 200 : 404, headers: { "X-Blob-Size": String(blob?.size ?? 0) } });
  } catch (error) {
    return apiError(error);
  }
}
