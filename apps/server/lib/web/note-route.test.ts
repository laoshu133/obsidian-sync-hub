import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/v1/vaults/[id]/file/route";

const mocks = vi.hoisted(() => ({
  requireOwnedVaultId: vi.fn(),
  readVaultFile: vi.fn(),
  saveWebText: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({ username: "alice" }),
}));
vi.mock("@/lib/vault", () => ({
  requireOwnedVaultId: mocks.requireOwnedVaultId,
  readVaultFile: mocks.readVaultFile,
}));
vi.mock("@/lib/edit", () => ({
  saveWebText: mocks.saveWebText,
}));
vi.mock("@/lib/api", () => import("../api"));

const selector = "alice/Notes";
const vaultId = "dc6a453e-8801-4afb-9464-afd082d48514";
const path = "note.md";
const url = `http://localhost/api/v1/vaults/${encodeURIComponent(selector)}/file`;
const context = { params: Promise.resolve({ id: selector }) };

describe("web note route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireOwnedVaultId.mockResolvedValue(vaultId);
  });

  it("reads the note by its authorized Vault UUID", async () => {
    const file = { path, content: "Original note", version: "v1" };
    mocks.readVaultFile.mockResolvedValue(file);

    const response = await GET(new Request(`${url}?path=${path}`), context);

    expect(mocks.requireOwnedVaultId).toHaveBeenCalledWith(selector, "alice");
    expect(mocks.readVaultFile).toHaveBeenCalledWith(vaultId, path);
    expect(await response.json()).toEqual(file);
  });

  it("saves the note by its authorized Vault UUID", async () => {
    const content = "Updated note";
    mocks.saveWebText.mockResolvedValue({ saved: true, version: "v2" });

    const response = await POST(new Request(url, {
      method: "POST",
      body: JSON.stringify({ path, content, baseVersion: "v1" }),
    }), context);

    expect(mocks.requireOwnedVaultId).toHaveBeenCalledWith(selector, "alice");
    expect(mocks.saveWebText).toHaveBeenCalledWith(vaultId, path, content, { baseVersion: "v1" });
    expect(response.status).toBe(200);
  });

  it("never reads a note when the Vault cannot be authorized", async () => {
    mocks.requireOwnedVaultId.mockRejectedValue(new Error("NOT_FOUND"));

    const response = await GET(new Request(`${url}?path=${path}`), context);

    expect(response.status).toBe(404);
    expect(mocks.readVaultFile).not.toHaveBeenCalled();
  });
});
