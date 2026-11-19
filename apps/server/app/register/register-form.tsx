"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm({ showSignIn }: { showSignIn: boolean }) {
  const [error, action, pending] = useActionState(registerAction, null);
  return <form action={action} className="mt-6 grid gap-4">
    <div className="grid gap-2"><Label htmlFor="username">Username</Label><Input id="username" name="username" maxLength={39} autoComplete="username" autoCapitalize="none" required /></div>
    <div className="grid gap-2">
      <Label htmlFor="password">Password</Label>
      <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} aria-describedby="password-length" required />
      <p id="password-length" className="text-xs text-muted-foreground">8 to 128 characters.</p>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button disabled={pending}>{pending ? "Creating..." : "Create account"}</Button>
    {showSignIn && <Link href="/login" className="text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>}
  </form>;
}
