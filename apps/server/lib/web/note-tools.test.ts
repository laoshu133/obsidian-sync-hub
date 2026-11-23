import { describe, expect, it } from "vitest";
import { applyTemplate, dailyNotePath, templateFiles } from "./note-tools";
import { readNoteTools, attachmentFolder, newNoteFolder } from "./obsidian-config";

const date = new Date(2026, 10, 23, 17, 6);

describe("vault note tools", () => {
  it("formats nested daily-note paths with Moment week and literal tokens", () => {
    expect(dailyNotePath({ folder: "日记", format: "GGGG/[W]WW/YYYY-MM-DD", template: "" }, date, "en"))
      .toBe("日记/2026/W48/2026-11-23.md");
  });

  it("uses configured defaults and per-variable date and time formats", () => {
    expect(applyTemplate("{{title}} {{date}} {{time}} {{date:Qo}} {{time:h:mm A}}", "Plan",
      { folder: "Templates", dateFormat: "DD MMM YYYY", timeFormat: "HH[h]mm" }, date, "en"))
      .toBe("Plan 23 Nov 2026 17h06 4th 5:06 PM");
  });

  it("lists Markdown notes only in the configured folder and its subfolders", () => {
    const tree = [
      { path: "Templates/Daily.md", type: "file" },
      { path: "Templates/Sub/Standup.MD", type: "file" },
      { path: "Templates/Sub", type: "folder" },
      { path: "Templates/image.png", type: "other" },
      { path: "Templates-old/Archived.md", type: "file" },
      { path: "Personal.md", type: "file" },
    ];
    expect(templateFiles(tree, "Templates")).toEqual(tree.slice(0, 2));
    expect(templateFiles(tree, "Missing")).toEqual([]);
    expect(templateFiles(tree, "")).toEqual([]);
  });

  it("reads and normalizes standard Obsidian configuration paths", () => {
    const config = readNoteTools({
      "daily-notes.json": { folder: "/", template: "Templates/Cafe\u0301" },
      "templates.json": { folder: "Templates/" },
    });
    expect(config.dailyNotes).toEqual({ folder: "", format: "YYYY-MM-DD", template: "Templates/Café.md" });
    expect(config.templates.folder).toBe("Templates");
    expect(readNoteTools({}).templates.folder).toBe("");
  });

  it.each(["../diary", "/diary", "journal/../diary"])("falls back safely for invalid folder %s", (folder) => {
    expect(readNoteTools({ "daily-notes.json": { folder } }).dailyNotes.folder).toBe("");
  });

  it("uses the app's note and attachment destination settings", () => {
    expect(newNoteFolder({ newFileLocation: "current" }, "Notes/A.md")).toBe("Notes");
    expect(newNoteFolder({ newFileLocation: "folder", newFileFolderPath: "Inbox" })).toBe("Inbox");
    expect(attachmentFolder({ attachmentFolderPath: "./assets" }, "Notes/A.md")).toBe("Notes/assets");
    expect(attachmentFolder({ attachmentFolderPath: "/" }, "Notes/A.md")).toBe("");
  });
});
