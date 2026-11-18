import { desc, eq } from "drizzle-orm";
import { FolderOpen, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createVaultAction } from "@/lib/actions";
import { currentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { vaults } from "@/lib/schema";

export default async function Home() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const items = await getDb().select().from(vaults).where(eq(vaults.ownerUsername, user.username)).orderBy(desc(vaults.createdAt));
  return <Shell user={user}><div className="p-6 lg:p-8">
    <div className="mb-6"><h1 className="text-2xl font-semibold">Vaults</h1><p className="mt-1 text-sm text-muted-foreground">Your synchronized workspaces</p></div>
    <Card className="mb-6"><CardContent><form action={createVaultAction} className="flex flex-wrap items-end gap-3"><div className="grid min-w-56 flex-1 gap-2"><Label htmlFor="vault-name">New vault</Label><Input id="vault-name" name="name" placeholder="Research notes" required maxLength={80} /></div><Button><Plus /> Create vault</Button></form></CardContent></Card>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((vault) => <Link href={`/${vault.fullName}`} key={vault.fullName}><Card className="h-full transition-colors hover:border-primary"><CardContent><FolderOpen className="mb-5 text-primary" size={22} /><strong>{vault.name}</strong><p className="mt-2 text-sm text-muted-foreground">{vault.retentionDays} days of version history</p></CardContent></Card></Link>)}</div>
    {!items.length && <p className="text-sm text-muted-foreground">Create a vault to connect your first Obsidian device.</p>}
  </div></Shell>;
}
