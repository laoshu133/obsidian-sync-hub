"use client";
import { useActionState } from "react";
import Link from "next/link";
import { registerAction } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm() {
  const [error, action, pending] = useActionState(registerAction, null);
  return <form action={action} className="mt-6 grid gap-4">
    <div className="grid gap-2"><Label>Username</Label><Input name="username" pattern="[a-z0-9](?:[a-z0-9-]*[a-z0-9])?" autoComplete="username" required /></div>
    <div className="grid gap-2"><Label>Password</Label><Input name="password" type="password" autoComplete="new-password" required /></div>
    {error && <p className="text-sm text-destructive">{error}</p>}
    <Button disabled={pending}>{pending ? "Creating..." : "Create account"}</Button>
    <Link href="/login" className="text-center text-sm text-muted-foreground">Back to sign in</Link>
  </form>;
}
