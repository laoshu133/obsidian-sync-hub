"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dismissApiKeyAction } from "@/lib/actions";

export function ClearKeyButton({ onDismiss }: { onDismiss: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <Button variant="outline" disabled={pending} onClick={async () => {
    onDismiss();
    await dismissApiKeyAction();
    startTransition(() => router.refresh());
  }}><X /> Dismiss</Button>;
}
