import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentUser } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";

export default async function DocsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <Shell user={user}><div className="p-6 lg:p-8"><div className="mb-6"><h1 className="text-2xl font-semibold">Connect Obsidian</h1></div><Card><CardContent className="space-y-4 text-sm leading-6">
    <h2>Plugin configuration</h2>
    <p>Install the plugin, enter your server URL, vault ID and a vault-scoped API key.</p>
    <p>HTTP is the durable baseline. Realtime transport activates during frequent editing and automatically falls back to HTTP.</p>
    <h2>Sync behavior</h2>
    <p>Text changes are merged using Loro. Attachments use content hashes. Deleted files remain recoverable in server history for the configured retention period.</p>
    <p>Paths are the resource identity. Explicit renames retain their document history; unrecognized moves become delete and create operations.</p>
  </CardContent></Card></div></Shell>;
}
