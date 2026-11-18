"use client";
import { useActionState } from "react";
import Link from "next/link";
import { loginAction } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ allowRegistration }: { allowRegistration: boolean }) {
  const [error, action, pending] = useActionState(loginAction, null);
  return <form action={action} className="mt-6 grid gap-4">
    <div className="grid gap-2"><Label htmlFor="username">Username</Label><Input id="username" name="username" autoComplete="username" required /></div>
    <div className="grid gap-2"><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" autoComplete="current-password" required /></div>
    {error && <p className="text-sm text-destructive">{error}</p>}
    <Button disabled={pending}>{pending ? "Signing in..." : "Sign in"}</Button>
    {allowRegistration && <Link href="/register" className="text-center text-sm text-muted-foreground hover:text-foreground">Create an account</Link>}
  </form>;
}
