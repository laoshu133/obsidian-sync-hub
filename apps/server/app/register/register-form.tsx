"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction, setupAction } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm({ setup = false }: { setup?: boolean }) {
  const [error, action, pending] = useActionState(setup ? setupAction : registerAction, null);
  return <form action={action} className="mt-6 grid gap-4">
    {setup && <div className="grid gap-2"><Label htmlFor="setup-token">Setup token</Label><Input id="setup-token" name="setupToken" type="password" autoComplete="off" required /></div>}
    <div className="grid gap-2"><Label htmlFor="username">Username</Label><Input id="username" name="username" maxLength={39} autoComplete="username" autoCapitalize="none" required /></div>
    <div className="grid gap-2">
      <Label htmlFor="password">Password</Label>
      <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} aria-describedby="password-length" required />
      <p id="password-length" className="text-xs text-muted-foreground">8 to 128 characters.</p>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button disabled={pending}>{pending ? "Creating..." : setup ? "Create administrator" : "Create account"}</Button>
    {!setup && <Link href="/login" className="text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>}
  </form>;
}
