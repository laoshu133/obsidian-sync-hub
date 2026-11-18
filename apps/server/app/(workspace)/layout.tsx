import { MainLayout } from "@/components/main-layout";
import { requirePageUser } from "@/lib/page-user";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await requirePageUser();
  return <MainLayout>{children}</MainLayout>;
}
