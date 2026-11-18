import { BookOpen, KeyRound, LogOut, Vault } from "lucide-react";
import Link from "next/link";
import { logoutAction } from "@/lib/actions";
import type { User } from "@/lib/auth";
import { Button } from "./ui/button";

export function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  return <div className="shell min-h-screen lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
    <aside className="border-b bg-[#202a30] text-[#e4e9ec] lg:border-r lg:border-b-0">
      <div className="flex h-16 items-center px-5 text-base font-semibold">Obsidian Sync Hub</div>
      <nav className="flex gap-1 px-3 pb-3 lg:grid lg:px-3">
        <Link className="flex flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm text-[#c8d2d8] hover:bg-[#303e46] hover:text-white" href="/"><Vault size={16} /> Vaults</Link>
        <Link className="flex flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm text-[#c8d2d8] hover:bg-[#303e46] hover:text-white" href="/keys"><KeyRound size={16} /> API keys</Link>
        <Link className="flex flex-1 items-center gap-2 rounded-md px-3 py-2 text-sm text-[#c8d2d8] hover:bg-[#303e46] hover:text-white" href="/docs"><BookOpen size={16} /> Guide</Link>
      </nav>
      <div className="mt-8 hidden px-5 text-xs text-[#a7b5bd] lg:block">{user.username}<form action={logoutAction}><Button className="mt-3 border-[#46545d] bg-transparent text-[#e4e9ec] hover:bg-[#303e46]" size="icon-sm" variant="outline" title="Sign out"><LogOut /></Button></form></div>
    </aside>
    <main className="min-w-0">{children}</main>
  </div>;
}
