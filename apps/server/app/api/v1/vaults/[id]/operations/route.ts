import { NextResponse } from "next/server";
import { encodeBase64, normalizeVaultPath } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createWebEvent } from "@/lib/edit";
import { commitVaultEvents } from "@/lib/sync";
import { assertVaultAccess, listActiveFiles } from "@/lib/vault";
import { fileHistory, latestContent, loadTextDocument, loadVaultEvents } from "@/lib/vault-history";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const { operation, path: rawPath, target: rawTarget } = await request.json();
    const path = normalizeVaultPath(String(rawPath ?? ""));
    const target = normalizeVaultPath(String(rawTarget ?? ""));
    if (target === path || target.startsWith(`${path}/`)) throw new Error("Choose a different destination");

    await commitVaultEvents(id, async (tx) => {
      const events = await loadVaultEvents(tx, id);
      const files = listActiveFiles(events);
      if (files.some((file) => file.path === target || file.path.startsWith(`${target}/`) || target.startsWith(`${file.path}/`))) {
        throw new Error("The destination already exists");
      }

      if (operation === "rename") {
        const sources = files.filter((file) => file.path === path || file.path.startsWith(`${path}/`));
        if (!sources.length) throw new Error("NOT_FOUND");
        return sources.map((file) => ({ ...createWebEvent("rename", target + file.path.slice(path.length)), oldPath: file.path }));
      }
      if (operation !== "copy") throw new Error("Unsupported file operation");

      const history = fileHistory(events, path);
      const source = latestContent(history);
      if (!source?.payload) throw new Error("NOT_FOUND");
      const base = createWebEvent("upsert", target);
      if (source.kind === "binary") return [{ ...base, kind: "binary", payload: source.payload }];

      const doc = loadTextDocument(fileHistory(events, target));
      const from = doc.oplogVersion();
      const content = loadTextDocument(history).getText("content").toString();
      const text = doc.getText("content");
      if (text.length) text.delete(0, text.length);
      if (content) text.insert(0, content);
      return [{ ...base, kind: "text", payload: encodeBase64(doc.export({ mode: "update", from })) }];
    });
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
