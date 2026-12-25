import { describe, it, expect } from "vitest";
import { noteTypeTokenName, resolveNoteTypeColor } from "./noteTypeColors";

describe("noteTypeColors", () => {
  it("builds a stable token name from an id", () => {
    expect(noteTypeTokenName("npc")).toBe("--note-type-npc");
  });

  it("normalises spaces, case, and punctuation", () => {
    expect(noteTypeTokenName("NPC Type")).toBe("--note-type-npc-type");
    expect(noteTypeTokenName(" clue ")).toBe("--note-type-clue");
  });

  it("falls back to 'unknown' for an empty id", () => {
    expect(noteTypeTokenName("")).toBe("--note-type-unknown");
  });

  it("resolves through the token with a manifest fallback", () => {
    expect(resolveNoteTypeColor("clue", "oklch(55% 0.2 45)")).toBe(
      "var(--note-type-clue, oklch(55% 0.2 45))",
    );
  });
});
