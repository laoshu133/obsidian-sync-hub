import { Card, CardContent } from "@/components/ui/card";
import { RegisterForm } from "./register-form";

export const dynamic = "force-dynamic";

export default function RegisterPage() {
  return <main className="grid min-h-screen place-items-center p-5"><Card className="w-full max-w-sm"><CardContent className="p-7"><h1 className="text-xl font-semibold">Create account</h1><p className="mt-2 text-sm text-muted-foreground">Registration must be enabled by the server administrator.</p><RegisterForm /></CardContent></Card></main>;
}
