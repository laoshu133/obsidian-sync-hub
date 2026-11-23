import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { blobs } from "@/lib/schema";
import { commitVaultEvents } from "@/lib/sync";
import { listActiveFiles, requireOwnedVaultId } from "@/lib/vault";
import { loadVaultEvents } from "@/lib/vault-history";
import { loadObsidianConfigs } from "@/lib/obsidian-config";
import { attachmentFolder } from "@/lib/web/obsidian-config";
import { normalizeVaultPath } from "@sync-hub/protocol";

let attachmentSequence = 0;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const id = await requireOwnedVaultId((await params).id, user.username);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > 50 * 1024 * 1024) throw new Error("Attachment exceeds 50 MB");
    const query = new URL(request.url).searchParams;
    const name = query.get("name") ?? "attachment";
    if (/[/\\]/.test(name)) throw new Error("Invalid attachment name");
    const explicitFolder = query.get("folder");
    const note = query.get("notePath");
    const folder = explicitFolder ?? attachmentFolder((await loadObsidianConfigs(id))["app.json"], note ? normalizeVaultPath(note) : undefined);
    let path = normalizeVaultPath([folder, name].filter(Boolean).join("/"));
    const hash = createHash("sha256").update(bytes).digest("hex");
    await getDb().insert(blobs).values({ hash, content: bytes.toString("base64"), size: bytes.length }).onConflictDoNothing();
    const accepted = await commitVaultEvents(id, async (tx) => {
      const files = listActiveFiles(await loadVaultEvents(tx, id));
      if (files.some((file) => path.startsWith(`${file.path}/`))) throw new Error("An attachment folder is occupied by a file");
      const [stem, extension] = name.match(/^(.+?)(\.[^.]*)$/)?.slice(1) ?? [name, ""];
      for (let copy = 1; files.some((file) => file.path === path || file.path.startsWith(`${path}/`)); copy++) {
        path = normalizeVaultPath([folder, `${stem} ${copy}${extension}`].filter(Boolean).join("/"));
      }
      return [{ eventId: randomUUID(), deviceId: "web", sequence: ++attachmentSequence, operation: "upsert", path, kind: "binary", payload: hash, size: bytes.length }];
    });
    return NextResponse.json({ path, hash, saved: accepted.length === 1 });
  } catch (error) {
    return apiError(error);
  }
}
