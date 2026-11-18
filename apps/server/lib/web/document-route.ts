export function documentUrl(vaultName: string, path: string): string {
  return `/${vaultName}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export function pathFromSegments(segments: string[]): string {
  // Next.js supplies already-decoded route parameters.
  return segments.join("/");
}
