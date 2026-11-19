import { VaultList } from "@/features/vault/vault-list";
import { loadVaultSummaries } from "@/lib/account-vaults";

export default async function Home() {
  return <VaultList items={await loadVaultSummaries()} />;
}
