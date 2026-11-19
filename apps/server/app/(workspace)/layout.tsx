import { MainLayout } from "@/components/main-layout";
import { loadAccountVaults } from "@/lib/account-vaults";
import { requirePageUser } from "@/lib/page-user";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const vaults = await loadAccountVaults();
  return <MainLayout username={user.username} vaultIds={vaults.map(({ fullName }) => fullName)}>{children}</MainLayout>;
}
