import { useCallback, useMemo, useState } from "react";
import type { AppView } from "../components/AppShell";

export interface NavigationHistoryEntry {
  view: AppView;
  noteId: string | null;
  timestamp: number;
}

export interface UseNavigationHistoryOptions {
  capacity?: number;
}

export function useNavigationHistory(
  options: UseNavigationHistoryOptions = {},
) {
  const capacity = options.capacity ?? 50;
  const [entries, setEntries] = useState<NavigationHistoryEntry[]>([]);
  const [index, setIndex] = useState(-1);

  const canGoBack = index > 0;
  const canGoForward = index >= 0 && index < entries.length - 1;

  const push = useCallback(
    (entry: Omit<NavigationHistoryEntry, "timestamp">) => {
      setEntries((prev) => {
        const nextIndex = index + 1;
        const trimmed = prev.slice(0, nextIndex);
        const next = [...trimmed, { ...entry, timestamp: Date.now() }];
        if (next.length > capacity) {
          next.shift();
        }
        return next;
      });
      setIndex((prev) => Math.min(prev + 1, capacity - 1));
    },
    [capacity, index],
  );

  const back = useCallback(() => {
    if (!canGoBack) return null;
    const nextIndex = Math.max(0, index - 1);
    const entry = entries[nextIndex];
    setIndex(nextIndex);
    return entry;
  }, [canGoBack, entries, index]);

  const forward = useCallback(() => {
    if (!canGoForward) return null;
    const nextIndex = Math.min(entries.length - 1, index + 1);
    const entry = entries[nextIndex];
    setIndex(nextIndex);
    return entry;
  }, [canGoForward, entries, index]);

  const current = useMemo(() => entries[index] ?? null, [entries, index]);

  const replaceCurrent = useCallback(
    (entry: Omit<NavigationHistoryEntry, "timestamp">) => {
      setEntries((prev) => {
        if (prev.length === 0) return [{ ...entry, timestamp: Date.now() }];
        const next = [...prev];
        next[index] = { ...entry, timestamp: Date.now() };
        return next;
      });
    },
    [index],
  );

  return {
    entries,
    index,
    canGoBack,
    canGoForward,
    push,
    back,
    forward,
    current,
    replaceCurrent,
  };
}
