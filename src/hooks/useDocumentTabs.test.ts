import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useDocumentTabs } from "./useDocumentTabs";
import { CampaignNote } from "../types";

const note = (id: string, title: string): CampaignNote =>
  ({
    id,
    title,
    path: `${id}.md`,
    frontmatter: {},
    content: "",
  }) as CampaignNote;

describe("useDocumentTabs", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers?.();
    return () => vi.useRealTimers?.();
  });

  it("opens a note and tracks it as the active tab", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    const n = note("n1", "Alpha");
    act(() => result.current.openTab(n));
    expect(result.current.tabs).toHaveLength(1);
    expect(result.current.activeTabId).toBe("n1");
  });

  it("does not duplicate tabs when opening the same note twice", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    act(() => result.current.openTab(note("n1", "Alpha")));
    act(() => result.current.openTab(note("n1", "Alpha Renamed")));
    expect(result.current.tabs).toHaveLength(1);
    expect(result.current.tabs[0].title).toBe("Alpha Renamed");
  });

  it("closes a tab and switches active to the next tab", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    act(() => result.current.openTab(note("n1", "Alpha")));
    act(() => result.current.openTab(note("n2", "Beta")));
    act(() => result.current.closeTab("n2"));
    expect(result.current.tabs).toHaveLength(1);
    expect(result.current.activeTabId).toBe("n1");
  });

  it("activates a tab via setActiveTabId", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    act(() => result.current.openTab(note("n1", "Alpha")));
    act(() => result.current.openTab(note("n2", "Beta")));
    act(() => result.current.setActiveTabId("n1"));
    expect(result.current.activeTabId).toBe("n1");
  });

  it("pins and unpins a tab", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    act(() => result.current.openTab(note("n1", "Alpha")));
    act(() => result.current.togglePin("n1"));
    expect(result.current.tabs[0].pinned).toBe(true);
    act(() => result.current.togglePin("n1"));
    expect(result.current.tabs[0].pinned).toBe(false);
  });

  it("evicts the least-recently-used unpinned tab at the 13th open", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    for (let i = 0; i < 12; i++) {
      act(() => result.current.openTab(note(`n${i}`, `Note ${i}`)));
    }
    expect(result.current.tabs).toHaveLength(12);
    act(() => result.current.openTab(note("n12", "Overflow")));
    expect(result.current.tabs).toHaveLength(12);
    expect(result.current.tabs.some((t: { id: string }) => t.id === "n0")).toBe(
      false,
    );
    expect(
      result.current.tabs.some((t: { id: string }) => t.id === "n12"),
    ).toBe(true);
  });

  it("evicts pinned tabs last", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    for (let i = 0; i < 12; i++) {
      act(() => result.current.openTab(note(`n${i}`, `Note ${i}`)));
    }
    act(() => result.current.togglePin("n0"));
    act(() => result.current.openTab(note("n12", "Overflow")));
    expect(result.current.tabs.some((t: { id: string }) => t.id === "n0")).toBe(
      true,
    );
  });

  it("persists and restores tabs per vault", () => {
    const { result: a } = renderHook(() => useDocumentTabs("vault-a"));
    act(() => a.current.openTab(note("n1", "Alpha")));
    const stored = localStorage.getItem("loreweaver:tabs:vault-a");
    expect(stored).toBeTruthy();
    const { result: b } = renderHook(() => useDocumentTabs("vault-a"));
    expect(b.current.tabs).toHaveLength(1);
    expect(b.current.activeTabId).toBe("n1");

    const { result: c } = renderHook(() => useDocumentTabs("vault-b"));
    expect(c.current.tabs).toHaveLength(0);
  });

  it("removes a tab that no longer exists in the provided notes list", () => {
    const { result, rerender } = renderHook(
      ({ notes }: { notes: CampaignNote[] }) =>
        useDocumentTabs("vault-a", notes),
      { initialProps: { notes: [note("n1", "Alpha"), note("n2", "Beta")] } },
    );
    act(() => result.current.openTab(note("n1", "Alpha")));
    act(() => result.current.openTab(note("n2", "Beta")));
    rerender({ notes: [note("n1", "Alpha")] });
    expect(result.current.tabs.some((t: { id: string }) => t.id === "n2")).toBe(
      false,
    );
  });

  it("returns the next active id when closing a tab", () => {
    const { result } = renderHook(() => useDocumentTabs("vault-a"));
    act(() => result.current.openTab(note("n1", "Alpha")));
    act(() => result.current.openTab(note("n2", "Beta")));
    let nextId: string | null = null;
    act(() => {
      nextId = result.current.closeTab("n2");
    });
    expect(nextId).toBe("n1");
    expect(result.current.activeTabId).toBe("n1");
  });

  it("does not clobber a different vault's tabs when a late notes update arrives", () => {
    const { result, rerender } = renderHook(
      ({ vaultPath, notes }: { vaultPath: string; notes: CampaignNote[] }) =>
        useDocumentTabs(vaultPath, notes),
      {
        initialProps: {
          vaultPath: "vault-a",
          notes: [note("a1", "Alpha")],
        },
      },
    );
    act(() => result.current.openTab(note("a1", "Alpha")));
    rerender({ vaultPath: "vault-b", notes: [note("b1", "Beta")] });
    act(() => result.current.openTab(note("b1", "Beta")));
    rerender({ vaultPath: "vault-b", notes: [] });
    expect(result.current.tabs).toHaveLength(1);
    expect(result.current.activeTabId).toBe("b1");
  });
});
