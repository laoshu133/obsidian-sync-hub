"use server";

import { redirect } from "next/navigation";
import { createSession, currentUser } from "@/lib/auth";
import { registerAccount } from "@/lib/registration";

async function submitAccount(form: FormData, mode: "setup" | "register") {
  if (await currentUser()) redirect("/");
  const result = await registerAccount(form, mode);
  if ("error" in result) return result.error ?? "Could not create account";
  await createSession(result.username);
  redirect(mode === "setup" ? "/" : "/pending");
}

export async function setupAction(_previous: string | null, form: FormData) {
  return submitAccount(form, "setup");
}

export async function registerAction(_previous: string | null, form: FormData) {
  return submitAccount(form, "register");
}
