"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { lockSiteSetup } from "@/lib/registration";
import { isAccountRole } from "@/lib/roles";
import { apiKeys, roleChanges, users } from "@/lib/schema";

type UpdateResult = { error: string } | { saved: true };

export async function updateUserAction(_previous: UpdateResult | null, form: FormData): Promise<UpdateResult> {
  const actor = await requireUser();
  if (actor.role !== "admin") return { error: "Administrator access is required" };

  const username = String(form.get("username") ?? "");
  const displayName = String(form.get("displayName") ?? "").trim();
  const role = form.get("role");
  if (displayName.length > 80) return { error: "Use a display name of up to 80 characters" };
  if (!isAccountRole(role)) return { error: "Select a valid role" };

  const result = await getDb().transaction(async (tx) => {
    // Serialize role changes so that concurrent demotions cannot remove the last administrator.
    await lockSiteSetup(tx);
    const [currentActor] = await tx.select({ role: users.role }).from(users).where(eq(users.username, actor.username));
    if (currentActor?.role !== "admin") return { error: "Administrator access is required" };
    const [target] = await tx.select({ role: users.role }).from(users).where(eq(users.username, username)).for("update");
    if (!target) return { error: "Account not found" };
    if (target.role === "admin" && role !== "admin") {
      const admins = await tx.select({ username: users.username }).from(users).where(eq(users.role, "admin")).limit(2);
      if (admins.length === 1) return { error: "Keep at least one administrator" };
    }

    await tx.update(users).set({ displayName: displayName || null, role }).where(eq(users.username, username));
    if (target.role !== role) {
      await tx.insert(roleChanges).values({ actor: actor.username, username, previousRole: target.role, newRole: role });
      if (role === "guest") await tx.delete(apiKeys).where(eq(apiKeys.username, username));
    }
    return { disconnect: role === "guest" && target.role !== role };
  });

  if (result.error) return { error: result.error };
  if (result.disconnect) {
    const realtime = globalThis as typeof globalThis & { syncHubDisconnectAccount?: (username: string) => void };
    realtime.syncHubDisconnectAccount?.(username);
  }
  revalidatePath("/users");
  if (actor.username === username) {
    revalidatePath("/settings");
    if (role !== "admin") redirect("/");
  }
  return { saved: true };
}
