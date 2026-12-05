import { describe, it, expect, beforeEach } from "vitest";
import { saveLastView, loadLastView, storageKey } from "./restoreLastView";

describe("restoreLastView", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and restores a view with no note", () => {
    saveLastView("/vault/a", "rules", null);
    const restored = loadLastView("/vault/a");
    expect(restored).toEqual({ view: "rules", noteId: null });
  });

  it("saves and restores a view with a note", () => {
    saveLastView("/vault/a", "vault", "note-1");
    const restored = loadLastView("/vault/a");
    expect(restored).toEqual({ view: "vault", noteId: "note-1" });
  });

  it("isolates saved views by vault path", () => {
    saveLastView("/vault/a", "rules", null);
    saveLastView("/vault/b", "map", "note-2");
    expect(loadLastView("/vault/a")).toEqual({ view: "rules", noteId: null });
    expect(loadLastView("/vault/b")).toEqual({ view: "map", noteId: "note-2" });
  });

  it("returns null when nothing is saved for a vault", () => {
    expect(loadLastView("/vault/unknown")).toBeNull();
  });

  it("uses a vault-scoped storage key", () => {
    expect(storageKey("/vault/a")).toBe("loreweaver:lastView:/vault/a");
  });
});
