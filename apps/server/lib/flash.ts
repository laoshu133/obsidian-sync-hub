import { cookies } from "next/headers";
import { headers } from "next/headers";

const COOKIE = "sync_hub_flash_key";

export async function flashApiKey(key: string): Promise<void> {
  const protocol = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
  (await cookies()).set(COOKIE, key, { httpOnly: true, sameSite: "strict", secure: protocol === "https", path: "/keys", maxAge: 60 });
}

export async function readApiKeyFlash(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

export async function clearApiKeyFlash(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
