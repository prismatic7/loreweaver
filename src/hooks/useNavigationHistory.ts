import { useCallback, useMemo, useRef, useState } from "react";
import type { AppView } from "../components/AppShell";

export interface NavigationHistoryEntry {
  view: AppView;
  noteId: string | null;
  timestamp: number;
}

export interface UseNavigationHistoryOptions {
  capacity?: number;
}

export interface NavigationHistoryState {
  entries: NavigationHistoryEntry[];
  index: number;
}

function makeEntry(entry: Omit<NavigationHistoryEntry, "timestamp">): NavigationHistoryEntry {
  return { ...entry, timestamp: Date.now() };
}

export function useNavigationHistory(
  vaultPath: string,
  options: UseNavigationHistoryOptions = {},
) {
  const capacity = options.capacity ?? 50;
  const [state, setState] = useState<NavigationHistoryState>({ entries: [], index: -1 });
  const vaultRef = useRef(vaultPath);

  // Reset whenever the vault changes. A separate reset ref keeps per-vault
  // history isolated so Back/Forward never leaks between worlds.
  if (vaultRef.current !== vaultPath) {
    vaultRef.current = vaultPath;
    setState({ entries: [], index: -1 });
  }

  const { entries, index } = state;

  const canGoBack = index > 0;
  const canGoForward = index >= 0 && index < entries.length - 1;

  const current = useMemo(() => entries[index] ?? null, [entries, index]);

  const push = useCallback(
    (entry: Omit<NavigationHistoryEntry, "timestamp">) => {
      setState((prev: NavigationHistoryState) => {
        const nextIndex = prev.index + 1;
        const trimmed = prev.entries.slice(0, nextIndex);
        const head = trimmed[trimmed.length - 1];
        const newEntry = makeEntry(entry);
        if (head && head.view === newEntry.view && head.noteId === newEntry.noteId) {
          return prev;
        }
        const next = [...trimmed, newEntry];
        if (next.length > capacity) {
          next.shift();
        }
        return { entries: next, index: nextIndex };
      });
    },
    [capacity],
  );

  const seed = useCallback(
    (entry: Omit<NavigationHistoryEntry, "timestamp">) => {
      setState((prev: NavigationHistoryState) => {
        if (prev.entries.length > 0) return prev;
        return { entries: [makeEntry(entry)], index: 0 };
      });
    },
    [],
  );

  const back = useCallback(() => {
    setState((prev: NavigationHistoryState) => {
      if (prev.index <= 0) return prev;
      return { ...prev, index: prev.index - 1 };
    });
  }, []);

  const forward = useCallback(() => {
    setState((prev: NavigationHistoryState) => {
      if (prev.index < 0 || prev.index >= prev.entries.length - 1) return prev;
      return { ...prev, index: prev.index + 1 };
    });
  }, []);

  const replaceCurrent = useCallback(
    (entry: Omit<NavigationHistoryEntry, "timestamp">) => {
      setState((prev: NavigationHistoryState) => {
        if (prev.entries.length === 0) {
          return { entries: [makeEntry(entry)], index: 0 };
        }
        const next = [...prev.entries];
        next[prev.index] = makeEntry(entry);
        return { ...prev, entries: next };
      });
    },
    [],
  );

  return {
    entries,
    index,
    canGoBack,
    canGoForward,
    push,
    seed,
    back,
    forward,
    current,
    replaceCurrent,
  };
}
