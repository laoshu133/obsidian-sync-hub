import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { normalizeVaultPath } from "@sync-hub/protocol";
import { getDb } from "./db";
import { vaultShortcuts } from "./schema";
import { commitVaultEvents } from "./sync";
import { listActiveFiles } from "./vault";
import { loadVaultEvents } from "./vault-history";

type ShortcutKind = typeof vaultShortcuts.$inferSelect.kind;
const scope = (vault: string, kind: ShortcutKind) => and(eq(vaultShortcuts.vaultName, vault), eq(vaultShortcuts.kind, kind));

export function listShortcuts(vault: string, kind: ShortcutKind) {
  return getDb().select({ id: vaultShortcuts.id, path: vaultShortcuts.path })
    .from(vaultShortcuts).where(scope(vault, kind)).orderBy(asc(vaultShortcuts.createdAt));
}

export async function addShortcut(vault: string, kind: ShortcutKind, input: string, code?: string) {
  const path = normalizeVaultPath(input);
  const id = kind === "bookmark" ? randomUUID() : (code?.trim().toLowerCase() || randomBytes(5).toString("hex"));
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)) throw new Error("Use letters, numbers and hyphens for the short code");

  await commitVaultEvents(vault, async (tx) => {
    const files = listActiveFiles(await loadVaultEvents(tx, vault));
    if (!files.some((entry) => entry.path === path)) throw new Error("NOT_FOUND");
    if (kind === "bookmark") {
      const [existing] = await tx.select({ id: vaultShortcuts.id }).from(vaultShortcuts)
        .where(and(scope(vault, kind), eq(vaultShortcuts.path, path))).limit(1);
      if (existing) return [];
    }

    const [saved] = await tx.insert(vaultShortcuts).values({ vaultName: vault, kind, path, id })
      .onConflictDoNothing().returning({ id: vaultShortcuts.id });
    if (!saved) throw new Error("This short code is already in use");
    return [];
  });
}

export async function removeShortcut(vault: string, kind: ShortcutKind, id: string) {
  await getDb().delete(vaultShortcuts).where(and(scope(vault, kind), eq(vaultShortcuts.id, id)));
}

export async function resolveShortLink(vault: string, code: string) {
  const [link] = await getDb().select({ path: vaultShortcuts.path }).from(vaultShortcuts)
    .where(and(scope(vault, "link"), eq(vaultShortcuts.id, code))).limit(1);
  return link?.path;
}
