import { eq } from "drizzle-orm";
import { normalizeName, normalizeVaultName } from "@sync-hub/protocol";
import { vaults } from "./schema.js";

export function isVaultId(value: string): boolean {
  return /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);
}

// Names are resolved only within the authenticated owner's vaults.
export function vaultSelector(selector: string, username: string) {
  if (selector.includes("/")) {
    const [owner, name] = normalizeVaultName(selector).split("/");
    return owner === username ? eq(vaults.name, name) : undefined;
  }
  return isVaultId(selector) ? eq(vaults.id, selector) : eq(vaults.name, normalizeName(selector, "vault"));
}

export const vaultReference = { id: vaults.id, name: vaults.name, username: vaults.ownerUsername };
