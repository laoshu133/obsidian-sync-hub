import { describe, expect, it } from "vitest";
import { documentUrl, pathFromSegments, vaultNameFromPathname, vaultUrl } from "./document-route";

describe("document page routes", () => {
  it.each([
    "欢迎.md",
    "Folder and 子目录/会议 #1?.md",
    "100% complete.md",
    "literal%2F.md",
    "cafe\u0301.md",
    "%E6%AC%A2%E8%BF%8E.md",
  ])("round-trips %s through encoded route parameters", (path) => {
    const url = documentUrl("alice/Notes", path);
    const segments = url.split("/").slice(3);
    expect(pathFromSegments(segments)).toBe(path);
  });

  it.each(["%", "%2F", "%5C", "%00", "..", ".", ""])("rejects invalid path segment %j", (segment) => {
    expect(pathFromSegments([segment])).toBeNull();
  });

  it.each([
    ["alice/Notes", "/alice/Notes"],
    ["go/Notes", "/~vault/go/Notes"],
    ["api/v1", "/~vault/api/v1"],
  ])("generates a workspace URL for %s", (vaultName, url) => {
    expect(vaultUrl(vaultName)).toBe(url);
    expect(documentUrl(vaultName, "folder/note.md")).toBe(`${url}/folder/note.md`);
    expect(vaultNameFromPathname(`${url}/folder/note.md`)).toBe(vaultName);
  });
});
