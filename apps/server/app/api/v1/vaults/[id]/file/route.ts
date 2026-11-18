import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assertVaultAccess, readVaultFile } from "@/lib/vault";
import { saveWebText } from "@/lib/edit";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    await assertVaultAccess(id, user.username);
    const path = new URL(request.url).searchParams.get("path") ?? "";
    const file = await readVaultFile(id, path);
    const knownVersion = new URL(request.url).searchParams.get("version");
    if (knownVersion && knownVersion === file.version) return new NextResponse(null, { status: 304 });
    return NextResponse.json(file);
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    await assertVaultAccess(id, user.username);
    const { path, content } = await request.json();
    if (typeof path !== "string" || typeof content !== "string") throw new Error("Path and content are required");
    return NextResponse.json({ saved: await saveWebText(id, path, content), version: (await readVaultFile(id, path)).version });
  } catch (error) { return apiError(error); }
}
