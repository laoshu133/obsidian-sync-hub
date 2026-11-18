import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { RegisterForm } from "./register-form";

export const dynamic = "force-dynamic";

export default function RegisterPage() {
  return <main className="grid min-h-screen place-items-center p-5"><Card className="w-full max-w-sm"><CardContent className="p-7"><h1 className="text-xl font-semibold">Create account</h1>{process.env.ALLOW_REGISTRATION === "true" ? <RegisterForm /> : <><p className="mt-2 text-sm text-muted-foreground">Registration is disabled on this server.</p><Link className="mt-4 inline-block underline" href="/login">Back to sign in</Link></>}</CardContent></Card></main>;
}
