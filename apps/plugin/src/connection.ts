import { requestUrl } from "obsidian";

export interface RemoteVault {
  id: string;
  name: string;
  owner: string;
  cursor: number;
}

export function normalizeServerUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid HTTP or HTTPS server URL.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("Enter the server URL without credentials, a query, or a fragment.");
  }
  return url.toString().replace(/\/+$/, "");
}

export async function listRemoteVaults(server: string, key: string): Promise<RemoteVault[] | null> {
  const response = await requestUrl({
    url: `${server}/api/v1/vaults`, method: "GET", headers: { Authorization: `Bearer ${key}` }, throw: false,
  });
  if (response.status === 404 || response.status === 405) return null;
  if (response.status === 401 || response.status === 403) throw new Error("The server rejected this API key.");
  if (response.status !== 200) throw new Error(`Could not load vaults (HTTP ${response.status}).`);
  const vaults = response.json?.vaults;
  if (!Array.isArray(vaults) || vaults.some((vault) => typeof vault?.id !== "string" ||
    typeof vault.name !== "string" || typeof vault.owner !== "string" || !Number.isSafeInteger(vault.cursor) || vault.cursor < 0)) {
    throw new Error("The server returned an invalid vault list.");
  }
  return vaults;
}

export async function checkManualVault(server: string, key: string, name: string): Promise<number> {
  const response = await requestUrl({
    url: `${server}/api/v1/sync/pull?vault=${encodeURIComponent(name)}&cursor=0`,
    method: "GET", headers: { Authorization: `Bearer ${key}` }, throw: false,
  });
  if (response.status !== 200) throw new Error("Could not verify this vault. Check the vault name and API key.");
  const cursor = response.json?.cursor;
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Error("The server returned an invalid vault cursor.");
  return cursor;
}


export async function hasRemoteCheckpoint(server: string, key: string, selector: string, cursor: number, eventId: string) {
  const response = await requestUrl({
    url: `${server}/api/v1/sync/pull?vault=${encodeURIComponent(selector)}&cursor=${cursor - 1}`,
    method: "GET", headers: { Authorization: `Bearer ${key}` }, throw: false,
  });
  if (response.status !== 200) throw new Error("Could not verify the vault's sync history.");
  const first = response.json?.events?.[0];
  return first?.cursor === cursor && first.eventId === eventId;
}
