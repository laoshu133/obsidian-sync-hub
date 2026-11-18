export function documentUrl(vaultName: string, path: string): string {
  return `/${vaultName}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export function pathFromSegments(segments: string[] | undefined): string {
  return (segments ?? []).map((segment) => decodeURIComponent(segment)).join("/");
}
