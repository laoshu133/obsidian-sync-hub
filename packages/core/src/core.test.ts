import { describe, expect, it } from "vitest";
import { LoroDoc } from "loro-crdt";
import { initializeDocument, readDocumentText, reconcileDocument } from "./document";

describe("Loro document reconciliation", () => {
  it("converges concurrent text edits", () => {
    const base = new LoroDoc();
    initializeDocument(base, "hello world");
    const snapshot = base.export({ mode: "snapshot" });
    const a = new LoroDoc();
    const b = new LoroDoc();
    a.import(snapshot);
    b.import(snapshot);
    reconcileDocument(a, "hello world", "hello brave world");
    reconcileDocument(b, "hello world", "hello world!");
    const updateA = a.export({ mode: "update" });
    const updateB = b.export({ mode: "update" });
    a.import(updateB);
    b.import(updateA);
    expect(readDocumentText(a)).toBe("hello brave world!");
    expect(readDocumentText(b)).toBe(readDocumentText(a));
  });

  it("does not discard an earlier prefix on repeated external saves", () => {
    const doc = new LoroDoc();
    initializeDocument(doc, "alpha\nbeta\ngamma");
    reconcileDocument(doc, readDocumentText(doc), "alpha\nchanged\ngamma");
    reconcileDocument(doc, readDocumentText(doc), "alpha\nchanged\ngamma\ndelta");
    expect(readDocumentText(doc)).toBe("alpha\nchanged\ngamma\ndelta");
  });
});
