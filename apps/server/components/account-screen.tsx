import type { ReactNode } from "react";
import { BrandLogo } from "./brand-logo";
import { Card, CardContent } from "./ui/card";

export function AccountScreen({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <main className="grid min-h-dvh place-items-center p-5">
    <Card className="w-full max-w-sm">
      <CardContent className="p-7">
        <div className="mb-4"><BrandLogo size={48} /></div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        {children}
      </CardContent>
    </Card>
  </main>;
}
