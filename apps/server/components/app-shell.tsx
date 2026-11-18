"use client";

import Link from "next/link";
import { BookOpen, FolderOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { AccountMenu } from "./account-menu";
import { useIsMobile } from "@/web/mobile";
import "@/web/styles/obsidian.scoped.css";

export function AppShell({ children, username }: { children: React.ReactNode; username: string }) {
  const pathname = usePathname();
  const mobile = useIsMobile();
  const page = pathname === "/keys" ? "API keys" : pathname === "/docs" ? "Guide" : pathname === "/" ? "Vaults" : "Vault";
  return <div className="sync-hub-workspace hub-shell">
    <nav className="hub-ribbon" aria-label="Application">
      <Link href="/" className="ribbon-brand" title="Obsidian Sync Hub" aria-label="Obsidian Sync Hub"><span>SH</span></Link>
      <div className="ribbon-group">
        <Link href="/" className={`ribbon-item ${pathname === "/" ? "active" : ""}`} title="Vaults" aria-label="Vaults"><FolderOpen /></Link>
        <Link href="/docs" className={`ribbon-item ${pathname === "/docs" ? "active" : ""}`} title="Connection guide" aria-label="Connection guide"><BookOpen /></Link>
      </div>
      <div className="ribbon-group bottom"><AccountMenu username={username} /></div>
    </nav>
    <main className="hub-main">
      <header className="hub-header"><div><span className="hub-product">Obsidian Sync Hub</span><span className="hub-page">{page}</span></div></header>
      <div className="hub-content">{children}</div>
    </main>
  </div>;
}
