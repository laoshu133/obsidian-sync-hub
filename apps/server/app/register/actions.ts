"use server";

import { redirect } from "next/navigation";
import { createSession, currentUser } from "@/lib/auth";
import { registerAccount } from "@/lib/registration";

export async function registerAction(_previous: string | null, form: FormData) {
  if (await currentUser()) redirect("/");
  const result = await registerAccount(form);
  if ("error" in result) return result.error ?? "Could not create account";
  await createSession(result.username);
  redirect(result.role === "admin" ? "/" : "/pending");
}
