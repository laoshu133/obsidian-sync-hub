import { cookies } from "next/headers";

const COOKIE = "sync_hub_flash_key";

export async function flashApiKey(key: string): Promise<void> {
  (await cookies()).set(COOKIE, key, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/keys", maxAge: 60 });
}

export async function readApiKeyFlash(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

export async function clearApiKeyFlash(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
