import { VaultList, loadAccountVaults } from "@/features/vault/vault-list";

export default async function VaultsPage() {
  return <VaultList items={await loadAccountVaults()} />;
}
