import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useNavigationHistory } from "./useNavigationHistory";

describe("useNavigationHistory", () => {
  beforeEach(() => {
    vi.useFakeTimers?.();
    vi.setSystemTime?.(Date.parse("2024-01-01T00:00:00.000Z"));
    return () => vi.useRealTimers?.();
  });

  it("records navigation entries and exposes current", () => {
    const { result } = renderHook(() => useNavigationHistory("vault-a"));
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    expect(result.current.current?.view).toBe("vault");
    expect(result.current.current?.noteId).toBe("n1");
  });

  it("allows back and forward navigation", () => {
    const { result } = renderHook(() => useNavigationHistory("vault-a"));
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    act(() => result.current.push({ view: "vault", noteId: "n2" }));
    expect(result.current.current?.noteId).toBe("n2");

    act(() => result.current.back());
    expect(result.current.current?.noteId).toBe("n1");

    act(() => result.current.forward());
    expect(result.current.current?.noteId).toBe("n2");
  });

  it("truncates forward branch on push after going back", () => {
    const { result } = renderHook(() => useNavigationHistory("vault-a"));
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    act(() => result.current.push({ view: "vault", noteId: "n2" }));
    act(() => result.current.push({ view: "vault", noteId: "n3" }));
    act(() => result.current.back());
    act(() => result.current.push({ view: "vault", noteId: "n4" }));
    expect(result.current.entries.map((e) => e.noteId)).toEqual([
      "n1",
      "n2",
      "n4",
    ]);
    expect(result.current.current?.noteId).toBe("n4");
  });

  it("reports correct canGoBack and canGoForward flags", () => {
    const { result } = renderHook(() => useNavigationHistory("vault-a"));
    expect(result.current.canGoBack).toBe(false);
    expect(result.current.canGoForward).toBe(false);

    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    expect(result.current.canGoBack).toBe(false);
    expect(result.current.canGoForward).toBe(false);

    act(() => result.current.push({ view: "vault", noteId: "n2" }));
    expect(result.current.canGoBack).toBe(true);
    expect(result.current.canGoForward).toBe(false);

    act(() => result.current.back());
    expect(result.current.canGoForward).toBe(true);
  });

  it("respects a custom capacity and evicts oldest entries", () => {
    const { result } = renderHook(() =>
      useNavigationHistory("vault-a", { capacity: 3 }),
    );
    for (let i = 0; i < 5; i++) {
      act(() => result.current.push({ view: "vault", noteId: `n${i}` }));
    }
    expect(result.current.entries).toHaveLength(3);
    expect(result.current.entries[0].noteId).toBe("n2");
  });

  it("replaces the current entry without adding a new one", () => {
    const { result } = renderHook(() => useNavigationHistory("vault-a"));
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    act(() => result.current.push({ view: "vault", noteId: "n2" }));
    act(() => result.current.replaceCurrent({ view: "vault", noteId: "n3" }));
    expect(result.current.entries).toHaveLength(2);
    expect(result.current.current?.noteId).toBe("n3");
  });

  it("resets history when the vault changes", () => {
    const { result, rerender } = renderHook(
      ({ vaultPath }: { vaultPath: string }) => useNavigationHistory(vaultPath),
      { initialProps: { vaultPath: "vault-a" } },
    );
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    expect(result.current.entries).toHaveLength(1);

    rerender({ vaultPath: "vault-b" });
    expect(result.current.entries).toHaveLength(0);
    expect(result.current.canGoBack).toBe(false);
  });

  it("does not push duplicate consecutive entries", () => {
    const { result } = renderHook(() => useNavigationHistory("vault-a"));
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    act(() => result.current.push({ view: "vault", noteId: "n1" }));
    expect(result.current.entries).toHaveLength(1);
  });
});
