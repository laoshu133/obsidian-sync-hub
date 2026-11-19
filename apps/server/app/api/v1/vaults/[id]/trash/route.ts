import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assertVaultAccess } from "@/lib/vault";
import { editTrash, listTrash } from "@/lib/vault-trash";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    return NextResponse.json(await listTrash(id));
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const { operation, eventId } = await request.json();
    if (operation !== "restore" && operation !== "purge" && operation !== "empty") throw new Error("Invalid trash operation");
    if (operation !== "empty" && typeof eventId !== "string") throw new Error("Choose a trash entry");
    await editTrash(id, operation, eventId);
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
