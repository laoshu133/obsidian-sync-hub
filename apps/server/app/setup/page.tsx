import { redirect } from "next/navigation";
import { AccountScreen } from "@/components/account-screen";
import { readSiteSetup } from "@/lib/registration";
import { RegisterForm } from "../register/register-form";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if ((await readSiteSetup()).initialized) redirect("/login");
  const configured = Boolean(process.env.SITE_SETUP_TOKEN);
  const description = configured ? "Use the server’s setup token to create the first administrator."
    : "Set SITE_SETUP_TOKEN in the server environment and restart the app to continue.";
  return <AccountScreen title="Set up Obsidian Sync Hub" description={description}>
    {configured && <RegisterForm setup />}
  </AccountScreen>;
}
