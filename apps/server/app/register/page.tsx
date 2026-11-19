import { redirect } from "next/navigation";
import { AccountScreen } from "@/components/account-screen";
import { currentUser } from "@/lib/auth";
import { readSiteSetup } from "@/lib/registration";
import { RegisterForm } from "./register-form";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (await currentUser()) redirect("/");
  const { initialized } = await readSiteSetup();
  const description = initialized ? "A workspace administrator will need to approve your access."
    : "The first account becomes the workspace administrator.";
  return <AccountScreen title="Create account" description={description}>
    <RegisterForm showSignIn={initialized} />
  </AccountScreen>;
}
