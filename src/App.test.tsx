import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";

// Mock Tauri core API
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd, _args) => {
    if (cmd === "get_vault_path") return "/mock/vault";
    if (cmd === "load_notes") {
      return [
        {
          id: "note-1",
          title: "Mock Note",
          path: "Worldbuilding/Mock Note.md",
          frontmatter: { type: "Note" },
          content: "Hello from mock note",
        },
      ];
    }
    if (cmd === "load_rules") return [];
    if (cmd === "load_settings") return {};
    if (cmd === "list_vaults") return [{ name: "default", path: "/mock/vault" }];
    if (cmd === "load_plugins") return [];
    if (cmd === "load_trash_notes") return [];
    return null;
  }),
  convertFileSrc: (path: string) => path,
}));

// Mock Tauri event API
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (_event, _handler) => {
    return () => {};
  }),
}));

const pressKey = (key: string, modifiers: { metaKey?: boolean; ctrlKey?: boolean } = {}) => {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...modifiers,
  });
  window.dispatchEvent(event);
};

describe("Loreweaver Main UI App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the Dashboard view by default", async () => {
    render(<App />);

    // Wait for the main elements to load
    await waitFor(() => {
      expect(screen.getByText("Campaign Workspace")).toBeInTheDocument();
    });

    expect(screen.getByText(/Welcome back, GM/)).toBeInTheDocument();
    
    // Check if the mock note loaded in the recent list
    await waitFor(() => {
      expect(screen.getByText("Mock Note")).toBeInTheDocument();
    });
  });

  it("allows switching views between dashboard, vault, and rules", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Campaign Workspace")).toBeInTheDocument();
    });

    // Find the Campaign Vault navigation button in the ribbon
    const vaultNav = screen.getByTitle("Campaign Vault");
    fireEvent.click(vaultNav);

    // Verify vault title is in document
    await waitFor(() => {
      expect(screen.getByText("Campaign Notes")).toBeInTheDocument();
    });

    // Find the Rulebooks & SRDs navigation button in the ribbon
    const rulesNav = screen.getByTitle("Rulebooks & SRDs");
    fireEvent.click(rulesNav);

    // Verify rules view has loaded
    await waitFor(() => {
      expect(screen.getByText("Rulebook Entries")).toBeInTheDocument();
    });
  });

  it("navigates back and forward through the history using the ribbon buttons", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Campaign Workspace")).toBeInTheDocument();
    });

    // Travel: dashboard -> vault -> rules
    const vaultNav = screen.getByTitle("Campaign Vault");
    const rulesNav = screen.getByTitle("Rulebooks & SRDs");

    fireEvent.click(vaultNav);
    await waitFor(() => {
      expect(screen.getByText("Campaign Notes")).toBeInTheDocument();
    });

    fireEvent.click(rulesNav);
    await waitFor(() => {
      expect(screen.getByText("Rulebook Entries")).toBeInTheDocument();
    });

    // Back should return to vault
    const backBtn = screen.getByTitle("Back");
    fireEvent.click(backBtn);
    await waitFor(() => {
      expect(screen.getByText("Campaign Notes")).toBeInTheDocument();
    });

    // Forward should return to rules
    const forwardBtn = screen.getByTitle("Forward");
    fireEvent.click(forwardBtn);
    await waitFor(() => {
      expect(screen.getByText("Rulebook Entries")).toBeInTheDocument();
    });
  });

  it("restores the last saved view instead of forcing the vault", async () => {
    // Simulate a previously saved view of "rules" for this vault
    localStorage.setItem(
      "loreweaver:lastView:/mock/vault",
      JSON.stringify({ view: "rules", noteId: null }),
    );

    render(<App />);

    // Should land on the saved "rules" view, not the vault
    await waitFor(() => {
      expect(screen.getByText("Rulebook Entries")).toBeInTheDocument();
    });
  });

  it("supports ⌘[ / ⌘] keyboard shortcuts for back and forward", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Campaign Workspace")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Campaign Vault"));
    await waitFor(() => {
      expect(screen.getByText("Campaign Notes")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Rulebooks & SRDs"));
    await waitFor(() => {
      expect(screen.getByText("Rulebook Entries")).toBeInTheDocument();
    });

    // ⌘[ to go back
    pressKey("[", { metaKey: true });
    await waitFor(() => {
      expect(screen.getByText("Campaign Notes")).toBeInTheDocument();
    });

    // ⌘] to go forward
    pressKey("]", { metaKey: true });
    await waitFor(() => {
      expect(screen.getByText("Rulebook Entries")).toBeInTheDocument();
    });
  });
});
