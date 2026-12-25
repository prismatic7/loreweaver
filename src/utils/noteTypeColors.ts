/**
 * Note-type colour tokens.
 *
 * Every world declares its note types in `world.json`; each carries a colour.
 * Rather than baking those literals into components, `useWorld` exposes them as
 * `--note-type-<id>` vars on the document root, and components resolve through
 * `resolveNoteTypeColor`. The manifest colour stays the fallback, so a missing
 * token (e.g. an unknown type) still renders correctly.
 */

const TOKEN_PREFIX = "--note-type-";

/** Normalise a note-type id into a stable CSS custom-property suffix. */
export function noteTypeTokenName(id: string): string {
  const slug = id
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${TOKEN_PREFIX}${slug || "unknown"}`;
}

/**
 * Resolve a note-type colour through the token layer, falling back to the
 * manifest-provided colour when the token has not been applied.
 */
export function resolveNoteTypeColor(id: string, fallback: string): string {
  return `var(${noteTypeTokenName(id)}, ${fallback})`;
}
