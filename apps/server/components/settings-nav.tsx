"use client";

import Link from "next/link";
import { KeyRound, UserRound, UsersRound } from "lucide-react";
import { usePathname } from "next/navigation";
import styles from "./surface.module.css";

const items = [
  { href: "/settings", label: "Account", Icon: UserRound },
  { href: "/keys", label: "API keys", Icon: KeyRound },
  { href: "/users", label: "User management", Icon: UsersRound },
];

export function SettingsNav({ showUserManagement }: { showUserManagement: boolean }) {
  const path = usePathname();
  return <nav className={styles.settingsNav} aria-label="Settings">
    {items.filter(({ href }) => href !== "/users" || showUserManagement).map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
      <Icon size={17} aria-hidden="true" />
      {label}
    </Link>)}
  </nav>;
}
