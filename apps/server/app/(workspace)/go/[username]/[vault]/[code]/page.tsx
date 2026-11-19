import { notFound, redirect } from "next/navigation";
import { loadOwnedVault } from "@/lib/web/vault-route";
import { documentUrl } from "@/lib/web/document-route";
import { resolveShortLink } from "@/lib/vault-shortcuts";

export default async function ShortLinkPage({ params }: {
  params: Promise<{ username: string; vault: string; code: string }>;
}) {
  const { username, vault: name, code } = await params;
  const { vault, fullName, files } = await loadOwnedVault(username, name);
  const path = await resolveShortLink(vault.id, code);
  if (!path || !files.some((file) => file.path === path)) notFound();
  redirect(documentUrl(fullName, path));
}
