import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { vaultsForAccount } from "@/lib/device";

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();
    if (typeof username !== "string" || typeof password !== "string") throw new Error("Username and password are required");
    return NextResponse.json({ vaults: await vaultsForAccount(username, password) });
  } catch (error) { return apiError(error); }
}
