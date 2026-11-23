import { notFound } from "next/navigation";
import { pathFromSegments } from "@/lib/web/document-route";
import { loadOwnedVault } from "@/lib/web/vault-route";
import { VaultEditor } from "./vault-editor";

export async function VaultPage({ params }: { params: Promise<{ username: string; vault: string; path?: string[] }> }) {
  const { username, vault: name, path } = await params;
  const { vault, fullName, files } = await loadOwnedVault(username, name);

  let initialPath: string | undefined;
  if (path) {
    const decoded = pathFromSegments(path);
    if (!decoded) notFound();
    const normalized = decoded.normalize("NFC");
    const file = files.find(({ path }) => path === decoded) ?? files.find(({ path }) => path === normalized);
    if (!file) notFound();
    initialPath = file.path;
  }

  return <VaultEditor vaultId={fullName} vaultName={vault.name} initialFiles={files} initialPath={initialPath} />;
}
