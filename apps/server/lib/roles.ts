export const accountRoles = ["guest", "user", "admin"] as const;
export type AccountRole = (typeof accountRoles)[number];
export const roleLabels: Record<AccountRole, string> = { guest: "Guest", user: "User", admin: "Administrator" };

export function isAccountRole(value: unknown): value is AccountRole {
  return accountRoles.some((role) => role === value);
}

export function hasWorkspaceAccess(role: AccountRole): boolean {
  return role === "user" || role === "admin";
}
