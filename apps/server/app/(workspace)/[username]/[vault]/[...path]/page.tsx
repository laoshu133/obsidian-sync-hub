import { notFound } from "next/navigation";
import { VaultEditor } from "@/features/vault/vault-editor";
import { loadOwnedVault } from "@/lib/web/vault-route";
import { pathFromSegments } from "@/lib/web/document-route";

export default async function DocumentPage({ params }: { params: Promise<{ username: string; vault: string; path: string[] }> }) {
  const { username, vault: name, path } = await params;
  const { vault, fullName, files } = await loadOwnedVault(username, name);
  const initialPath = pathFromSegments(path);
  if (!files.some((file) => file.path === initialPath)) notFound();
  return <VaultEditor vaultId={fullName} vaultName={vault.name} initialFiles={files} initialPath={initialPath} />;
}
