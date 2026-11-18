import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assertVaultAccess, readVaultAttachment } from "@/lib/vault";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const attachment = await readVaultAttachment(id, new URL(request.url).searchParams.get("path") ?? "");
    const path = new URL(request.url).searchParams.get("path") ?? "";
    const contentType = /\.(png)$/i.test(path) ? "image/png" : /\.(jpe?g)$/i.test(path) ? "image/jpeg" : /\.(gif)$/i.test(path) ? "image/gif" : /\.(webp)$/i.test(path) ? "image/webp" : /\.(svg)$/i.test(path) ? "image/svg+xml" : /\.(mp4|m4v|mov)$/i.test(path) ? "video/mp4" : /\.(webm)$/i.test(path) ? "video/webm" : /\.(mp3)$/i.test(path) ? "audio/mpeg" : /\.(wav)$/i.test(path) ? "audio/wav" : /\.(ogg|ogv)$/i.test(path) ? "audio/ogg" : /\.(m4a)$/i.test(path) ? "audio/mp4" : /\.(pdf)$/i.test(path) ? "application/pdf" : "application/octet-stream";
    const headers = new Headers({
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(path.split("/").at(-1) ?? "attachment")}"`,
      "X-Content-SHA256": attachment.hash,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    if (contentType === "image/svg+xml") headers.set("Content-Security-Policy", "sandbox");
    return new NextResponse(Buffer.from(attachment.content, "base64"), { headers });
  } catch (error) { return apiError(error); }
}
