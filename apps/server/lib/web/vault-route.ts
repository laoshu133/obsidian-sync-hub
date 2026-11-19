import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requirePageUser } from "@/lib/page-user";
import { vaults } from "@/lib/schema";
import { listVaultFiles } from "@/lib/vault";

export const loadOwnedVault = cache(async (username: string, name: string) => {
  const user = await requirePageUser();
  if (username !== user.username) notFound();

  const [vault] = await getDb().select().from(vaults)
    .where(and(eq(vaults.ownerUsername, user.username), eq(vaults.name, name))).limit(1);
  if (!vault) notFound();

  return { vault, fullName: `${username}/${vault.name}`, files: await listVaultFiles(vault.id) };
});
