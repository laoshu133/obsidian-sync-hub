import type { User } from "@/lib/auth";
import { AppShell } from "./app-shell";

export function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  return <AppShell username={user.username}>{children}</AppShell>;
}
