import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "./auth";
import { hasWorkspaceAccess } from "./roles";

export const requireSignedInUser = cache(async () => {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
});

export async function requirePageUser() {
  const user = await requireSignedInUser();
  if (!hasWorkspaceAccess(user.role)) redirect("/pending");
  return user;
}

export async function requireAdminPageUser() {
  const user = await requirePageUser();
  if (user.role !== "admin") notFound();
  return user;
}
