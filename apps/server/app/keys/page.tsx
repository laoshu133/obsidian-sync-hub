import { desc, eq } from "drizzle-orm";
import { KeyRound, Trash2 } from "lucide-react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { revokeApiKeyAction } from "@/lib/actions";
import { currentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { apiKeys, vaults } from "@/lib/schema";
import { CreateKeyForm } from "./create-key-form";
import { readApiKeyFlash } from "@/lib/flash";

export default async function KeysPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = getDb();
  const [keys, userVaults] = await Promise.all([db.select().from(apiKeys).where(eq(apiKeys.username, user.username)).orderBy(desc(apiKeys.createdAt)), db.select().from(vaults).where(eq(vaults.ownerUsername, user.username))]);
  const key = await readApiKeyFlash();
  return <Shell user={user}><div className="p-6 lg:p-8">
    <div className="mb-6"><h1 className="text-2xl font-semibold">API keys</h1><p className="mt-1 text-sm text-muted-foreground">Authenticate Obsidian devices with a vault-scoped key.</p></div>
    <Card className="mb-6"><CardContent><CreateKeyForm vaults={userVaults.map((vault) => vault.fullName)} initialKey={key ?? null} /></CardContent></Card>
    <Card><CardContent className="overflow-x-auto p-0"><table className="w-full text-sm"><thead className="text-muted-foreground"><tr className="border-b text-left">{["Name", "Prefix", "Created", "Last used", ""].map((title) => <th className="p-4 font-medium" key={title}>{title}</th>)}</tr></thead><tbody>
      {keys.map((key) => <tr className="border-b last:border-0" key={key.prefix}><td className="p-4"><span className="flex items-center gap-2"><KeyRound size={14} /> {key.name}</span></td><td className="p-4"><code className="rounded bg-muted px-2 py-1">{key.prefix}</code></td><td className="p-4">{key.createdAt.toLocaleDateString()}</td><td className="p-4">{key.lastUsedAt?.toLocaleDateString() ?? "Never"}</td><td className="p-4"><form action={revokeApiKeyAction}><input type="hidden" name="prefix" value={key.prefix} /><Button variant="ghost" size="icon-sm" title="Revoke key"><Trash2 /></Button></form></td></tr>)}
    </tbody></table>{!keys.length && <p className="p-5 text-sm text-muted-foreground">No API keys yet.</p>}</CardContent></Card>
  </div></Shell>;
}
