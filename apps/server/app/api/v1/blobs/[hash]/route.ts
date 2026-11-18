import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, vaultNameFrom } from "@/lib/api";
import { verifyApiKey } from "@/lib/auth";
import { verifyToken } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { blobs } from "@/lib/schema";
import { eq } from "drizzle-orm";

type Context = { params: Promise<{ hash: string }> };

export async function PUT(request: Request, context: Context) {
  try {
    const vaultId = vaultNameFrom(request);
    if (!await verifyApiKey(request, vaultId)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    const { hash } = await context.params;
    const bytes = Buffer.from(await request.arrayBuffer());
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
    const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!await verifyToken(token, vaultId)) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
    const { hash } = await context.params;
    const [blob] = await getDb().select().from(blobs).where(eq(blobs.hash, hash)).limit(1);
    if (!blob) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return new NextResponse(Buffer.from(blob.content, "base64"), { headers: { "Content-Type": "application/octet-stream", "X-Content-SHA256": hash } });
  } catch (error) {
    return apiError(error);
  }
}

export async function HEAD(request: Request, context: Context) {
  const vaultId = vaultNameFrom(request);
  if (!await verifyToken(request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "", vaultId)) return new NextResponse(null, { status: 401 });
  const { hash } = await context.params;
  const [blob] = await getDb().select({ size: blobs.size }).from(blobs).where(eq(blobs.hash, hash)).limit(1);
  return new NextResponse(null, { status: blob ? 200 : 404, headers: { "X-Blob-Size": String(blob?.size ?? 0) } });
}
