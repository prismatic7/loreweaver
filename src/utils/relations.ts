import { CampaignNote } from "../types";

export interface Relation {
  target: string;
  meaning: string;
  strength: number;
  status: "current" | "former" | "hidden";
  since?: string;
  until?: string;
  note?: string;
}

export interface RelationWithSource extends Relation {
  sourceNote: CampaignNote;
}

const STATUSES = new Set<Relation["status"]>(["current", "former", "hidden"]);

function clampStrength(value: unknown): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 1;
  if (value < 1) return 1;
  if (value > 5) return 5;
  return Math.round(value);
}

function isValidStatus(value: unknown): value is Relation["status"] {
  return typeof value === "string" && STATUSES.has(value as Relation["status"]);
}

function parseRelationEntry(entry: unknown): Relation | null {
  if (typeof entry === "string") {
    return {
      target: entry,
      meaning: "",
      strength: 1,
      status: "current",
    };
  }

  if (entry === null || typeof entry !== "object") {
    return null;
  }

  const obj = entry as Record<string, unknown>;
  const target = typeof obj.target === "string" ? obj.target : "";
  if (!target) return null;

  const meaning = typeof obj.meaning === "string" ? obj.meaning.trim().toLowerCase() : "";
  const strength = clampStrength(obj.strength);
  const status = isValidStatus(obj.status) ? obj.status : "current";
  const since = typeof obj.since === "string" ? obj.since : undefined;
  const until = typeof obj.until === "string" ? obj.until : undefined;
  const note = typeof obj.note === "string" ? obj.note : undefined;

  return {
    target,
    meaning,
    strength,
    status,
    since,
    until,
    note,
  };
}

/**
 * Parse a note's `relations` frontmatter into a list of typed Relation objects.
 * Accepts either a single object or an array of objects/strings.
 * Bare strings become legacy relations with default values.
 * Non-string/non-object entries and malformed objects are skipped.
 */
export function parseRelations(frontmatter: Record<string, unknown> | undefined): Relation[] {
  if (!frontmatter) return [];
  const raw = frontmatter.relations;
  if (raw === undefined || raw === null) return [];

  const entries = Array.isArray(raw) ? raw : [raw];
  const relations: Relation[] = [];

  for (const entry of entries) {
    const parsed = parseRelationEntry(entry);
    if (parsed) relations.push(parsed);
  }

  return relations;
}

function normaliseTitle(title: string): string {
  return title.toLowerCase().trim();
}

/**
 * Find all relations in `notes` that point to the note identified by
 * `noteIdOrTitle`. Returns the source note alongside each relation.
 * Self-references are ignored.
 */
export function incomingRelations(
  notes: CampaignNote[],
  noteIdOrTitle: string,
): RelationWithSource[] {
  const targetNote = notes.find(
    (n) =>
      n.id === noteIdOrTitle ||
      normaliseTitle(n.title) === normaliseTitle(noteIdOrTitle),
  );
  if (!targetNote) return [];

  const results: RelationWithSource[] = [];

  for (const note of notes) {
    if (note.id === targetNote.id) continue;
    for (const relation of parseRelations(note.frontmatter)) {
      const relationTarget = relation.target;
      if (
        relationTarget === targetNote.id ||
        normaliseTitle(relationTarget) === normaliseTitle(targetNote.title)
      ) {
        results.push({ ...relation, sourceNote: note });
      }
    }
  }

  return results;
}
