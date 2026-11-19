import { redirect } from "next/navigation";
import { AccountScreen } from "@/components/account-screen";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions";
import { requireSignedInUser } from "@/lib/page-user";
import { hasWorkspaceAccess } from "@/lib/roles";

export default async function PendingPage() {
  const user = await requireSignedInUser();
  if (hasWorkspaceAccess(user.role)) redirect("/");
  return <AccountScreen title="Access pending" description="Contact your workspace administrator to open access for your account.">
    <p className="mt-4 break-all text-sm">Signed in as <strong>{user.username}</strong></p>
    <div className="mt-6 grid gap-3">
      <Button asChild><a href="/pending">Check access</a></Button>
      <form action={logoutAction}><Button className="w-full" variant="outline">Sign out</Button></form>
    </div>
  </AccountScreen>;
}
