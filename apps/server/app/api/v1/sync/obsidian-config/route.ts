import { NextResponse } from "next/server";
import { apiError, requireKeyVault } from "@/lib/api";
import { parseObsidianConfigUpdates, syncObsidianConfigs } from "@/lib/obsidian-config";

export async function PUT(request: Request) {
  try {
    const { id } = await requireKeyVault(request);
    const body = await request.text();
    if (Buffer.byteLength(body) > 1024 * 1024) throw new Error("Obsidian configuration exceeds 1 MB");
    await syncObsidianConfigs(id, parseObsidianConfigUpdates(JSON.parse(body)));
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
