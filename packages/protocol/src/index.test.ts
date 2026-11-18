import { describe, expect, it } from "vitest";
import { decodeBase64, encodeBase64, hashContent, normalizeName, normalizeVaultName, normalizeVaultPath } from "./index";

describe("portable protocol primitives", () => {
  it("normalizes separators and Unicode", () => {
    expect(normalizeVaultPath("folder\\note.md")).toBe("folder/note.md");
    expect(normalizeVaultPath("./folder/cafe\u0301.md")).toBe("folder/café.md");
  });

  it("rejects traversal", () => {
    expect(() => normalizeVaultPath("../secret")).toThrow();
    expect(() => normalizeVaultPath("/absolute")).toThrow();
  });

  it("hashes and encodes bytes consistently", async () => {
    const bytes = new TextEncoder().encode("Obsidian Sync Hub");
    expect(await hashContent(bytes)).toHaveLength(64);
    expect(decodeBase64(encodeBase64(bytes))).toEqual(bytes);
  });
});

describe("account and vault identity", () => {
  it("uses a GitHub-style username/vaultname key", () => {
    expect(normalizeVaultName("alice/my-notes")).toBe("alice/my-notes");
    expect(normalizeName("Alice", "username")).toBe("alice");
    expect(normalizeVaultName("alice/MiDocs")).toBe("alice/MiDocs");
    expect(normalizeVaultName("alice/My-Research")).toBe("alice/My-Research");
  });

  it("rejects ambiguous or unsafe names", () => {
    for (const value of ["alice", "alice/", "/notes", "alice/a/b", "alice/my notes", "alice/-notes", "alice/my--notes"]) expect(() => normalizeVaultName(value)).toThrow();
  });
});
