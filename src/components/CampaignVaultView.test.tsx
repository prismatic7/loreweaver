import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CampaignVaultView, CampaignVaultViewProps } from "./CampaignVaultView";
import { CampaignNote } from "../types";

const invokeMock = vi.fn<(...args: unknown[]) => Promise<unknown>>(
  async () => [],
);

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("./MarkdownEditor", () => ({
  default: () => <div data-testid="mock-markdown-editor" />,
}));

const mockNotes: CampaignNote[] = [
  {
    id: "note-1",
    title: "Ancient Ruins",
    path: "World/Ancient Ruins.md",
    frontmatter: { type: "Location", tags: ["exploration"] },
    content: "Deep in the forest...",
  },
  {
    id: "note-2",
    title: "Elira the Sage",
    path: "NPCs/Elira.md",
    frontmatter: { type: "NPC" },
    content: "An old wizard...",
  },
];

const notesByFolder: Record<string, CampaignNote[]> = {
  World: [mockNotes[0]],
  NPCs: [mockNotes[1]],
};

function makeProps(overrides: Partial<CampaignVaultViewProps> = {}): CampaignVaultViewProps {
  return {
    activeView: "vault",
    notesByFolder,
    collapsedFolders: {},
    setCollapsedFolders: vi.fn(),
    selectedNoteId: "",
    setSelectedNoteId: vi.fn(),
    currentNote: undefined,
    isEditingNote: false,
    setIsEditingNote: vi.fn(),
    editTitle: "",
    setEditTitle: vi.fn(),
    editFrontmatter: {},
    setEditFrontmatter: vi.fn(),
    editContent: "",
    setEditContent: vi.fn(),
    setContextMenu: vi.fn(),
    activeFolderDropdown: null,
    setActiveFolderDropdown: vi.fn(),
    renderFolderDropdown: () => null,
    handleNewNote: vi.fn(),
    handleNewFolder: vi.fn(),
    handleTrashNote: vi.fn(),
    renderMarkdown: (content: string) => <div>{content}</div>,
    currentCanvasFolder: null,
    setCurrentCanvasFolder: vi.fn(),
    handleNormalizeVaultMarkdown: vi.fn(),
    triggerImmediateSave: vi.fn(),
    notes: mockNotes,
    setActiveView: vi.fn(),
    onSelectNoteFromCanvas: vi.fn(),
    onSelectCanvas: vi.fn(),
    ...overrides,
  };
}

describe("CampaignVaultView Component", () => {
  it("renders folders and their notes", () => {
    render(<CampaignVaultView {...makeProps()} />);

    expect(screen.getByText("World")).toBeInTheDocument();
    expect(screen.getByText("NPCs")).toBeInTheDocument();
    expect(screen.getByText("Ancient Ruins")).toBeInTheDocument();
    expect(screen.getByText("Elira the Sage")).toBeInTheDocument();
  });

  it("selects a note and switches to vault view", () => {
    const setSelectedNoteId = vi.fn();
    const setActiveView = vi.fn();
    render(
      <CampaignVaultView
        {...makeProps({ setSelectedNoteId, setActiveView })}
      />,
    );

    fireEvent.click(screen.getByText("Ancient Ruins"));
    expect(setSelectedNoteId).toHaveBeenCalledWith("note-1");
    expect(setActiveView).toHaveBeenCalledWith("vault");
  });

  it("collapses and expands a folder", () => {
    const setCollapsedFolders = vi.fn();
    render(
      <CampaignVaultView {...makeProps({ setCollapsedFolders })} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Toggle World folder" }));
    expect(setCollapsedFolders).toHaveBeenCalled();
  });

  it("renders note metadata and allows editing the title", () => {
    const setEditTitle = vi.fn();
    const setIsEditingNote = vi.fn();
    render(
      <CampaignVaultView
        {...makeProps({
          currentNote: mockNotes[0],
          isEditingNote: true,
          editTitle: "Ancient Ruins",
          editFrontmatter: { type: "Location", tags: ["exploration"] },
          setEditTitle,
          setIsEditingNote,
        })}
      />,
    );

    const titleInput = screen.getByPlaceholderText("Note Title");
    expect(titleInput).toHaveValue("Ancient Ruins");

    fireEvent.change(titleInput, { target: { value: "Ruins of Eldoria" } });
    expect(setEditTitle).toHaveBeenCalledWith("Ruins of Eldoria");

    expect(screen.getByDisplayValue("Location")).toBeInTheDocument();
    expect(screen.getByDisplayValue("exploration")).toBeInTheDocument();
  });

  it("renders preview mode with rendered markdown", () => {
    render(
      <CampaignVaultView
        {...makeProps({
          currentNote: mockNotes[0],
          isEditingNote: false,
          renderMarkdown: (content: string) => <div data-testid="preview">{content}</div>,
        })}
      />,
    );

    // "Ancient Ruins" appears in both the sidebar folder list and the doc title,
    // so scope the assertion to the preview body.
    expect(screen.getByTestId("preview")).toHaveTextContent("Deep in the forest...");
  });

  describe("History panel", () => {
    beforeEach(() => {
      invokeMock.mockReset();
    });

    const revisionA = {
      id: "rev-1",
      note_id: "note-1",
      path: "World/Ancient Ruins.md",
      title: "Ancient Ruins",
      content: "Original line.\n",
      frontmatter_json: "{}",
      content_hash: 123,
      cause: "save",
      created_at: 1700000001,
    };

    const revisionB = {
      id: "rev-2",
      note_id: "note-1",
      path: "World/Ancient Ruins.md",
      title: "Ancient Ruins",
      content: "Updated line.\n",
      frontmatter_json: "{}",
      content_hash: 124,
      cause: "save",
      created_at: 1700000002,
    };

    it("loads revisions when the History button is clicked", async () => {
      invokeMock.mockImplementation(async (cmd: unknown) => {
        if (cmd === "list_note_revisions") return [revisionB, revisionA];
        return [];
      });

      render(
        <CampaignVaultView
          {...makeProps({
            currentNote: mockNotes[0],
            isEditingNote: false,
          })}
        />,
      );

      fireEvent.click(screen.getByTestId("history-btn"));

      await waitFor(() => {
        expect(invokeMock).toHaveBeenCalledWith("list_note_revisions", { noteId: "note-1" });
      });

      expect(screen.getByTestId("history-panel")).toBeInTheDocument();
    });

    it("fetches a revision when selected and opens restore confirmation", async () => {
      invokeMock.mockImplementation(async (cmd: unknown, args?: unknown) => {
        if (cmd === "list_note_revisions") return [revisionA];
        if (cmd === "get_note_revision") {
          const payload = (args as Record<string, string> | undefined) ?? {};
          if (payload.id === "rev-1") return revisionA;
        }
        return [];
      });

      render(
        <CampaignVaultView
          {...makeProps({
            currentNote: mockNotes[0],
            isEditingNote: false,
          })}
        />,
      );

      fireEvent.click(screen.getByTestId("history-btn"));
      const revisionButton = await screen.findByLabelText(/Revision from/);
      fireEvent.click(revisionButton);

      await waitFor(() => {
        expect(invokeMock).toHaveBeenCalledWith("get_note_revision", { id: "rev-1" });
      });

      expect(screen.getByRole("button", { name: /Restore this version/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Restore this version/i }));

      expect(screen.getByText(/Restore this revision/)).toBeInTheDocument();
    });
  });
});
