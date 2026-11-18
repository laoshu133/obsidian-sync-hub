import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { vaults } from "@/lib/schema";
import { listVaultFiles } from "@/lib/vault";
import { pathFromSegments } from "@/lib/web/document-route";
import { VaultEditor } from "@/app/vaults/[id]/vault-editor";

export default async function DocumentPage({ params }: { params: Promise<{ username: string; vault: string; path: string[] }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { username, vault: name, path } = await params;
  const fullName = `${username}/${name}`;
  if (username !== user.username) notFound();
  const [vault] = await getDb().select().from(vaults).where(and(eq(vaults.ownerUsername, user.username), eq(vaults.fullName, fullName))).limit(1);
  if (!vault) notFound();
  const files = await listVaultFiles(fullName);
  const documentPath = pathFromSegments(path);
  if (!files.some((file) => file.path === documentPath)) notFound();
  return <div className="workspace-shell"><Shell user={user}><VaultEditor vaultId={fullName} initialFiles={files} vaultName={vault.name} initialPath={documentPath} /></Shell></div>;
}
