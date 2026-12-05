import type { AppView } from "../components/AppShell";

const VIEW_KEY = "loreweaver:lastView";

export interface LastView {
  view: AppView;
  noteId: string | null;
}

export function storageKey(vaultPath: string) {
  return `${VIEW_KEY}:${vaultPath}`;
}

export function saveLastView(
  vaultPath: string,
  view: AppView,
  noteId: string | null,
) {
  if (!vaultPath) return;
  try {
    localStorage.setItem(
      storageKey(vaultPath),
      JSON.stringify({ view, noteId }),
    );
  } catch {
    // Ignore localStorage errors.
  }
}

export function loadLastView(vaultPath: string): LastView | null {
  if (!vaultPath) return null;
  try {
    const raw = localStorage.getItem(storageKey(vaultPath));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastView;
    if (!parsed || typeof parsed.view !== "string") return null;
    return { view: parsed.view, noteId: parsed.noteId ?? null };
  } catch {
    return null;
  }
}
