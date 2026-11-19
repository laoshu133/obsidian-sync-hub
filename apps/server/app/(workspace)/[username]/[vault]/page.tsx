import { VaultEditor } from "@/features/vault/vault-editor";
import { loadOwnedVault } from "@/lib/web/vault-route";

export default async function NamedVaultPage({ params }: { params: Promise<{ username: string; vault: string }> }) {
  const { username, vault: name } = await params;
  const { vault, fullName, files } = await loadOwnedVault(username, name);
  return <VaultEditor vaultId={fullName} vaultName={vault.name} initialFiles={files} />;
}
