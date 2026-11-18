import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createDeviceKey } from "@/lib/device";

export async function POST(request: Request) {
  try {
    const { vault, deviceName, password } = await request.json();
    if (typeof vault !== "string" || typeof password !== "string") throw new Error("Vault and password are required");
    return NextResponse.json(await createDeviceKey(vault, String(deviceName ?? ""), password));
  } catch (error) { return apiError(error); }
}
