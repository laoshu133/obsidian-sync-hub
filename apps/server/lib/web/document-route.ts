const vaultNamespace = "~vault";
const reservedVaultOwners = new Set(["api", "go"]);

export function vaultUrl(vaultName: string): string {
  const [owner] = vaultName.split("/");
  return reservedVaultOwners.has(owner) ? `/${vaultNamespace}/${vaultName}` : `/${vaultName}`;
}

export function vaultNameFromPathname(pathname: string): string {
  const [, first, second, third] = pathname.split("/");
  return first === vaultNamespace ? `${second ?? ""}/${third ?? ""}` : `${first ?? ""}/${second ?? ""}`;
}

export function documentUrl(vaultName: string, path: string): string {
  return `${vaultUrl(vaultName)}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export function pathFromSegments(segments: string[]): string | null {
  // Next.js App Router encodes each catch-all segment before handing it to the page.
  try {
    const decoded = segments.map((segment) => decodeURIComponent(segment));
    if (!decoded.length || decoded.some((segment) => !segment || segment === "." || segment === ".." || /[/\\\0]/.test(segment))) {
      return null;
    }
    return decoded.join("/");
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
}
