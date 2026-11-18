"use client";

import MainLayout from "@/web/components/MainLayout";
import { usePathname } from "next/navigation";
import "@/web/styles/obsidian.scoped.css";

export function AppShell({ children, username }: { children: React.ReactNode; username: string }) {
  const pathname = usePathname();
  const module = pathname === "/keys" ? "keys" : pathname === "/docs" ? "guide" : "vaults";
  return <div className="sync-hub-workspace hub-shell"><MainLayout username={username} module={module}>{children}</MainLayout></div>;
}
