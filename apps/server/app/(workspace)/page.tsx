import { redirect } from "next/navigation";
import { VaultList, loadAccountVaults } from "@/features/vault/vault-list";

export default async function Home() {
  const items = await loadAccountVaults();
  if (items.length === 1) redirect(`/${items[0].fullName}`);
  return <VaultList items={items} welcome />;
}
