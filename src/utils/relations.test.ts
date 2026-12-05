import { describe, it, expect } from "vitest";
import { CampaignNote } from "../types";
import { incomingRelations, parseRelations } from "./relations";

function makeNote(overrides: Partial<CampaignNote> = {}): CampaignNote {
  return {
    id: "n1",
    title: "Titus Crow",
    path: "People/Titus Crow.md",
    frontmatter: {},
    content: "",
    ...overrides,
  };
}

describe("parseRelations", () => {
  it("returns an empty array when no relations key exists", () => {
    expect(parseRelations({ type: "npc" })).toEqual([]);
  });

  it("parses a bare string entry as a legacy relation", () => {
    expect(parseRelations({ relations: ["The Harbour"] })).toEqual([
      { target: "The Harbour", meaning: "", strength: 1, status: "current" },
    ]);
  });

  it("parses a full object entry with all fields", () => {
    const frontmatter = {
      relations: [
        {
          target: "Vex",
          meaning: "rival",
          strength: 4,
          status: "current",
          since: "1245-03-11",
          until: "1250-01-01",
          note: "Sworn enemy",
        },
      ],
    };
    expect(parseRelations(frontmatter)).toEqual([
      {
        target: "Vex",
        meaning: "rival",
        strength: 4,
        status: "current",
        since: "1245-03-11",
        until: "1250-01-01",
        note: "Sworn enemy",
      },
    ]);
  });

  it("clamps strength to 1..5", () => {
    expect(
      parseRelations({
        relations: [
          { target: "a", strength: 0 },
          { target: "b", strength: 9 },
          { target: "c", strength: 3 },
          { target: "d", strength: "lots" },
        ],
      }).map((r) => r.strength),
    ).toEqual([1, 5, 3, 1]);
  });

  it("defaults status to current for unknown values", () => {
    expect(
      parseRelations({
        relations: [
          { target: "a", status: "banished" },
          { target: "b" },
          { target: "c", status: "former" },
        ],
      }).map((r) => r.status),
    ).toEqual(["current", "current", "former"]);
  });

  it("skips non-string, non-object entries", () => {
    expect(
      parseRelations({
        relations: ["The Harbour", 123, null, undefined, true, { target: "Vex" }],
      }),
    ).toEqual([
      { target: "The Harbour", meaning: "", strength: 1, status: "current" },
      { target: "Vex", meaning: "", strength: 1, status: "current" },
    ]);
  });

  it("ignores unknown keys", () => {
    const result = parseRelations({
      relations: [
        {
          target: "Vex",
          meaning: "rival",
          unknownKey: "should be ignored",
        },
      ],
    });
    expect(result[0]).not.toHaveProperty("unknownKey");
    expect(result[0]).toEqual({
      target: "Vex",
      meaning: "rival",
      strength: 1,
      status: "current",
    });
  });

  it("handles a single relation object not in an array", () => {
    expect(
      parseRelations({
        relations: { target: "Vex", meaning: "ally" },
      }),
    ).toEqual([
      { target: "Vex", meaning: "ally", strength: 1, status: "current" },
    ]);
  });

  it("lower-cases and trims meaning", () => {
    const result = parseRelations({
      relations: [{ target: "Vex", meaning: "  RIVAL  " }],
    });
    expect(result[0].meaning).toBe("rival");
  });
});

describe("incomingRelations", () => {
  const vex = makeNote({ id: "vex", title: "Vex" });
  const harbour = makeNote({ id: "harbour", title: "The Harbour" });
  const crow = makeNote({
    id: "crow",
    title: "Titus Crow",
    frontmatter: {
      relations: [
        { target: "Vex", meaning: "rival", strength: 4, status: "current" },
        { target: "The Harbour", meaning: "ally" },
      ],
    },
  });

  it("matches by id", () => {
    const incoming = incomingRelations([vex, crow], "vex");
    expect(incoming).toHaveLength(1);
    expect(incoming[0].sourceNote.id).toBe("crow");
    expect(incoming[0].meaning).toBe("rival");
  });

  it("matches by title case-insensitively", () => {
    const incoming = incomingRelations([harbour, crow], "the harbour");
    expect(incoming).toHaveLength(1);
    expect(incoming[0].sourceNote.id).toBe("crow");
    expect(incoming[0].meaning).toBe("ally");
  });

  it("ignores self-references", () => {
    const selfReferential = makeNote({
      id: "crow",
      title: "Titus Crow",
      frontmatter: {
        relations: [{ target: "crow", meaning: "self" }],
      },
    });
    expect(incomingRelations([selfReferential], "crow")).toHaveLength(0);
  });

  it("returns multiple incoming relations from different sources", () => {
    const other = makeNote({
      id: "other",
      title: "Other",
      frontmatter: {
        relations: [{ target: "Vex", meaning: "mentor" }],
      },
    });
    const incoming = incomingRelations([vex, crow, other], "vex");
    expect(incoming).toHaveLength(2);
    expect(incoming.map((r) => r.sourceNote.id).sort()).toEqual(["crow", "other"]);
  });
});
