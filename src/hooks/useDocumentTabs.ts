import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CampaignNote } from "../types";

export interface DocumentTab {
  id: string;
  title: string;
  pinned: boolean;
  touchedAt: number;
}

export interface UseDocumentTabsOptions {
  maxTabs?: number;
}

const TAB_KEY = "loreweaver:tabs";
const MAX_TABS_DEFAULT = 12;

function storageKey(vault: string) {
  return `${TAB_KEY}:${vault}`;
}

export function useDocumentTabs(
  vaultPath: string,
  notes: CampaignNote[] = [],
  options: UseDocumentTabsOptions = {},
) {
  const maxTabs = options.maxTabs ?? MAX_TABS_DEFAULT;
  const [tabs, setTabs] = useState<DocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  // loadedVaultRef guards all side effects so they only run when both tabs
  // and notes belong to the current vault. This prevents World A's tabs
  // being written into World B's storage key during a vault switch.
  const loadedVaultRef = useRef<string | null>(null);

  // Load persisted tabs when the vault changes.
  useEffect(() => {
    loadedVaultRef.current = null;
    if (!vaultPath) {
      setTabs([]);
      setActiveTabId(null);
      return;
    }
    setTabs([]);
    setActiveTabId(null);
    try {
      const raw = localStorage.getItem(storageKey(vaultPath));
      if (raw) {
        const parsed = JSON.parse(raw) as {
          tabs: DocumentTab[];
          activeTabId: string | null;
        };
        setTabs(Array.isArray(parsed.tabs) ? parsed.tabs : []);
        setActiveTabId(parsed.activeTabId ?? null);
      } else {
        setTabs([]);
        setActiveTabId(null);
      }
    } catch {
      setTabs([]);
      setActiveTabId(null);
    }
    loadedVaultRef.current = vaultPath;
  }, [vaultPath]);

  // Persist tabs whenever they change, but only for the currently loaded vault.
  useEffect(() => {
    if (!vaultPath || loadedVaultRef.current !== vaultPath) return;
    localStorage.setItem(
      storageKey(vaultPath),
      JSON.stringify({ tabs, activeTabId }),
    );
  }, [vaultPath, tabs, activeTabId]);

  // Prune tabs whose notes no longer exist in the vault, keeping active valid.
  // Gated on loadedVaultRef so a late loadNotes() from a previous world does
  // not wipe the current world's tabs.
  useEffect(() => {
    if (!notes.length || loadedVaultRef.current !== vaultPath) return;
    setTabs((prev: DocumentTab[]) => {
      const noteIds = new Set(notes.map((n) => n.id));
      const filtered = prev.filter((tab: DocumentTab) => noteIds.has(tab.id));
      if (filtered.length === prev.length) return prev;
      return filtered;
    });
    setActiveTabId((current: string | null) => {
      if (!current) return current;
      const exists = notes.some((n) => n.id === current);
      return exists ? current : null;
    });
  }, [notes, vaultPath]);

  const openTab = useCallback(
    (note: CampaignNote) => {
      setTabs((prev: DocumentTab[]) => {
        const existing = prev.find((t: DocumentTab) => t.id === note.id);
        if (existing) {
          // Touch the existing tab and keep the known title if we have one.
          return prev.map((t: DocumentTab) =>
            t.id === note.id
              ? { ...t, title: note.title, touchedAt: Date.now() }
              : t,
          );
        }

        const now = Date.now();
        const next = [
          ...prev,
          { id: note.id, title: note.title, pinned: false, touchedAt: now },
        ];
        if (next.length > maxTabs) {
          // Evict the least-recently-used unpinned tab, but never evict the
          // tab that is being opened.
          const lruIndex = next
            .map((t: DocumentTab, i: number) => ({ t, i }))
            .filter(({ t }: { t: DocumentTab }) => !t.pinned && t.id !== note.id)
            .sort(
              (
                a: { t: DocumentTab; i: number },
                b: { t: DocumentTab; i: number },
              ) => a.t.touchedAt - b.t.touchedAt,
            )[0]?.i;
          if (lruIndex !== undefined) {
            next.splice(lruIndex, 1);
          }
        }
        return next;
      });
      setActiveTabId(note.id);
    },
    [maxTabs],
  );

  const closeTab = useCallback(
    (id: string) => {
      const current = activeTabId;
      const remaining = tabs.filter((t: DocumentTab) => t.id !== id);
      const nextId = current === id ? remaining[0]?.id ?? null : current;
      setTabs((prev: DocumentTab[]) => {
        const idx = prev.findIndex((t: DocumentTab) => t.id === id);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1);
        return next;
      });
      setActiveTabId(nextId);
      return nextId;
    },
    [tabs, activeTabId],
  );

  const togglePin = useCallback((id: string) => {
    setTabs((prev: DocumentTab[]) =>
      prev.map((t: DocumentTab) =>
        t.id === id ? { ...t, pinned: !t.pinned } : t,
      ),
    );
  }, []);

  const touchTab = useCallback((id: string) => {
    setTabs((prev: DocumentTab[]) =>
      prev.map((t: DocumentTab) =>
        t.id === id ? { ...t, touchedAt: Date.now() } : t,
      ),
    );
  }, []);

  const activeTab = useMemo(
    () => tabs.find((t: DocumentTab) => t.id === activeTabId) ?? null,
    [tabs, activeTabId],
  );

  return {
    tabs,
    activeTabId,
    activeTab,
    setActiveTabId,
    openTab,
    closeTab,
    togglePin,
    touchTab,
    loaded: loadedVaultRef.current === vaultPath,
  };
}
