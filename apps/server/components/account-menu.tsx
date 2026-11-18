"use client";

import Link from "next/link";
import { BookOpen, ChevronDown, KeyRound, LogOut, UserRound } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { logoutAction } from "@/lib/actions";

export function AccountMenu({ username }: { username: string }) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><button className="account-trigger" title="Account settings" aria-label={`Account: ${username}`}><UserRound /><ChevronDown size={12} /></button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8} className="account-menu">
      <DropdownMenuLabel>{username}</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild><Link href="/keys"><KeyRound /> API keys</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link href="/docs"><BookOpen /> Connection guide</Link></DropdownMenuItem>
      <DropdownMenuSeparator />
      <form action={logoutAction}><DropdownMenuItem asChild><button type="submit"><LogOut /> Sign out</button></DropdownMenuItem></form>
    </DropdownMenuContent>
  </DropdownMenu>;
}
