import { NextResponse } from "next/server";
import { clearApiKeyFlash } from "@/lib/flash";

export async function GET(request: Request) {
  await clearApiKeyFlash();
  return NextResponse.json({ cleared: true });
}
