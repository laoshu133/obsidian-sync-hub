import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { bootstrapAdmin } from "@/lib/actions";
import { Card, CardContent } from "@/components/ui/card";
import { BrandLogo } from "@/components/brand-logo";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await bootstrapAdmin();
  if (await currentUser()) redirect("/");
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <Card className="w-full max-w-sm">
        <CardContent className="p-7">
          <div className="mb-4"><BrandLogo size={48} /></div>
          <h1 className="text-xl font-semibold">Obsidian Sync Hub</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sign in to your self-hosted workspace.</p>
          <LoginForm allowRegistration={process.env.ALLOW_REGISTRATION === "true"} />
        </CardContent>
      </Card>
    </main>
  );
}
