import { requestUrl } from "obsidian";

export interface RemoteVault { name: string; fullName: string }

async function post<T>(server: string, path: string, body: object): Promise<T> {
  const response = await requestUrl({ url: `${server.replace(/\/$/, "")}${path}`, method: "POST", contentType: "application/json", body: JSON.stringify(body), throw: false });
  if (response.status !== 200) throw new Error(response.json?.error ?? `Connection failed: HTTP ${response.status}`);
  return response.json as T;
}

export function listRemoteVaults(server: string, username: string, password: string): Promise<{ vaults: RemoteVault[] }> {
  return post(server, "/api/v1/account/vaults", { username, password });
}

export function createDeviceKey(server: string, vault: RemoteVault, password: string, deviceName: string): Promise<{ key: string; vaultName: string }> {
  return post(server, "/api/v1/device-keys", { vault: vault.fullName, password, deviceName });
}
