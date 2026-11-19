import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { listKeyVaults, requestKey } from "@/lib/api-auth";

export async function GET(request: Request) {
  try {
    return NextResponse.json({ vaults: await listKeyVaults(requestKey(request)) }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}
