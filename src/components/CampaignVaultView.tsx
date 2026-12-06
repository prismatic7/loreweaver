import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Eye,
  PenLine,
  Trash2,
  Copy,
  Image as ImageIcon,
  Columns2,
  History,
} from "lucide-react";
import { CampaignNote, DEFAULT_PROVENANCE_TAXONOMY, ProvenanceType } from "../types";
import type { NoteRevision } from "../bindings";
import { NoteOutline } from "./NoteOutline";
import { parseNoteTags } from "../utils/tags";
import { VaultTree } from "./VaultTree";
import { CoWriterDiff } from "./CoWriterDiff";
import { diffLines } from "../utils/diff";
import { SavedSearchesSection } from "./SavedSearchesSection";
import { ConfirmModal } from "./Modals";

export interface TemplateProperty {
  type: "number" | "boolean" | "string";
  default: any;
}

export interface TemplateAction {
  label: string;
  hook: string;
  plugin: string;
}

export interface TemplateEntry {
  name: string;
  properties: Record<string, TemplateProperty>;
  actions: TemplateAction[];
}

const MarkdownEditor = lazy(() => import("./MarkdownEditor"));
const FolderCanvas = lazy(() => import("./FolderCanvas"));

export interface CampaignVaultViewProps {
  activeView: "dashboard" | "vault" | "rules" | "ai" | "settings" | "canvas" | "trash";
  notesByFolder: Record<string, CampaignNote[]>;
  collapsedFolders: Record<string, boolean>;
  setCollapsedFolders: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  selectedNoteId: string;
  setSelectedNoteId: (id: string) => void;
  currentNote: CampaignNote | undefined;
  isEditingNote: boolean;
  setIsEditingNote: (editing: boolean) => void;
  editTitle: string;
  setEditTitle: (title: string) => void;
  editFrontmatter: Record<string, any>;
  setEditFrontmatter: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  editContent: string;
  setEditContent: (content: string) => void;
  setContextMenu: (
    menu: {
      x: number;
      y: number;
      type: "note" | "folder" | "rule" | "rule-folder";
      targetId: string;
      path?: string;
      isRulebook?: boolean;
    } | null,
  ) => void;
  activeFolderDropdown: string | null;
  setActiveFolderDropdown: (key: string | null) => void;
  handleGenerateImageFromNote?: (title: string, content: string) => void;
  isGeneratingImage?: boolean;
  renderFolderDropdown: (folderName: string, isRulebook?: boolean) => React.ReactNode;
  handleNewNote: (folder?: string, templateType?: string) => void;
  /** Saved searches / smart folders (F4.3). */
  savedSearches?: import("../bindings").SavedSearch[];
  activeSavedSearchId?: string | null;
  savedSearchMatchCount?: number | null;
  onRunSavedSearch?: (id: string) => void;
  onClearSavedSearch?: () => void;
  onDeleteSavedSearch?: (id: string) => void;
  onSaveSavedSearch?: (name: string, query: string, kind: "filter" | "fts") => void;
  /** Bulk actions for the tree's multi-selection (F4.2). */
  onBulkTrashNotes?: (paths: string[]) => Promise<void> | void;
  onBulkMoveNotes?: (paths: string[], targetFolder: string) => Promise<void> | void;
  onBulkTagNotes?: (paths: string[], tag: string) => Promise<void> | void;
  handleNewFolder: (parentFolder?: string) => void;
  handleTrashNote: (path: string) => void;
  renderMarkdown: (content: string) => React.ReactNode;
  currentCanvasFolder: string | null;
  setCurrentCanvasFolder: (folder: string | null) => void;
  handleNormalizeVaultMarkdown: () => void;
  triggerImmediateSave: () => void;
  notes: CampaignNote[];
  setActiveView: (view: "dashboard" | "vault" | "rules" | "ai" | "settings" | "canvas" | "trash") => void;
  onSelectNoteFromCanvas: (noteId: string) => void;
  onSelectCanvas: (canvasPath: string) => void;
  /** World provenance taxonomy; falls back to DEFAULT_PROVENANCE_TAXONOMY. */
  provenanceTaxonomy?: ProvenanceType[];
  discoveredFolders?: string[];
  onRenameNote?: (note: CampaignNote, newTitle: string) => Promise<void> | void;
  onRenameFolder?: (oldFolder: string, newFolderName: string) => Promise<void> | void;
  onMoveNote?: (notePath: string, targetFolder: string) => Promise<void> | void;
  onMoveFolder?: (folderPath: string, targetFolder: string) => Promise<void> | void;
  onDuplicateNote?: (note: CampaignNote) => Promise<void> | void;
  onArchiveNote?: (note: CampaignNote) => Promise<void> | void;
  onArchiveFolder?: (folderPath: string) => Promise<void> | void;
  onChangeNoteIcon?: (note: CampaignNote, iconName: string | null) => Promise<void> | void;
  onRevealInFileManager?: (path: string) => void;
  onImportFiles?: (targetFolder: string, files: FileList | File[]) => Promise<void> | void;
  onOpenImportDialog?: (targetFolder?: string) => void;
}

/**
 * CampaignVaultView Component
 * 
 * Renders the primary filesystem-first tree navigation for the campaign vault.
 * 
 * Educational Notes:
 * - Tree Filesystem-First Rendering: Notes are grouped by their physical folder paths on disk. 
 *   The component relies on the `notesByFolder` map to render a collapsible tree structure.
 * - Custom React Action Confirmation Modals: Destructive actions like trashing a note do not 
 *   use native `window.confirm()` as per project rules. They delegate to `handleTrashNote`, 
 *   which should trigger a custom React overlay modal.
 * - Trash/Restore Process: Moving notes to the trash delegates path operations to the backend, 
 *   abstracting away direct filesystem deletion from the frontend view.
 * - Cross-Vault Scoping Constraint: All workspace access (e.g., tree rendering and filesystem operations) 
 *   must be strictly scoped by the active campaign vault path to prevent cross-vault data leaks.
 */
export const CampaignVaultView: React.FC<CampaignVaultViewProps> = ({
  activeView,
  notesByFolder,
  collapsedFolders,
  setCollapsedFolders,
  selectedNoteId,
  setSelectedNoteId,
  currentNote,
  isEditingNote,
  setIsEditingNote,
  editTitle,
  setEditTitle,
  editFrontmatter,
  setEditFrontmatter,
  editContent,
  setEditContent,
  setContextMenu: _setContextMenu,
  activeFolderDropdown,
  setActiveFolderDropdown,
  renderFolderDropdown,
  handleNewNote,
  handleNewFolder,
  onBulkTrashNotes,
  onBulkMoveNotes,
  onBulkTagNotes,
  savedSearches = [],
  activeSavedSearchId = null,
  savedSearchMatchCount = null,
  onRunSavedSearch,
  onClearSavedSearch,
  onDeleteSavedSearch,
  onSaveSavedSearch,
  handleTrashNote,
  renderMarkdown,
  currentCanvasFolder,
  setCurrentCanvasFolder,
  handleNormalizeVaultMarkdown,
  triggerImmediateSave,
  notes,
  setActiveView,
  onSelectNoteFromCanvas,
  onSelectCanvas,
  handleGenerateImageFromNote,
  isGeneratingImage,
  provenanceTaxonomy = DEFAULT_PROVENANCE_TAXONOMY,
  discoveredFolders,
  onRenameNote,
  onRenameFolder,
  onMoveNote,
  onMoveFolder,
  onDuplicateNote,
  onArchiveNote,
  onArchiveFolder,
  onChangeNoteIcon,
  onRevealInFileManager,
  onImportFiles,
  onOpenImportDialog,
}) => {
  const [templates, setTemplates] = useState<TemplateEntry[]>([]);
  const [splitMode, setSplitMode] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseLeft, setReviseLeft] = useState("");
  const [reviseRight, setReviseRight] = useState("");
  const [reviseInstruction, setReviseInstruction] = useState("");
  const [revisePromptOpen, setRevisePromptOpen] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<NoteRevision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState<NoteRevision | null>(null);
  const [restoringRevisionId, setRestoringRevisionId] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);

  const handleRevise = async () => {
    const instruction = reviseInstruction.trim();
    if (!instruction) return;
    setIsRevising(true);
    try {
      const revised = await invoke<string>("revise_text", {
        text: editContent,
        instruction,
      });
      setReviseLeft(editContent);
      setReviseRight(revised);
      setRevisePromptOpen(false);
      setReviseOpen(true);
    } catch (err) {
      console.error("Revise failed:", err);
    } finally {
      setIsRevising(false);
    }
  };

  const handleHumanise = async () => {
    try {
      const raw = await invoke<string>("execute_plugin_hook", {
        pluginId: "unslop",
        hook: "clean_note",
        payload: JSON.stringify({ title: editTitle, content: editContent }),
      });
      const parsed = JSON.parse(raw) as { content?: string };
      const cleaned = typeof parsed?.content === "string" ? parsed.content : editContent;
      setReviseLeft(editContent);
      setReviseRight(cleaned);
      setReviseOpen(true);
    } catch (err) {
      console.error("Humanise failed:", err);
    }
  };

  const loadRevisions = useCallback(async (noteId: string) => {
    try {
      const data = await invoke<NoteRevision[]>("list_note_revisions", { noteId });
      setRevisions(data || []);
      setSelectedRevision(null);
    } catch (err) {
      console.error("Failed to load revisions:", err);
    }
  }, []);

  const handleToggleHistory = useCallback(async () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next && currentNote?.id) {
      setSelectedRevision(null);
      await loadRevisions(currentNote.id);
    } else if (!next) {
      setSelectedRevision(null);
    }
  }, [historyOpen, currentNote, loadRevisions]);

  const handleSelectRevision = useCallback(async (rev: NoteRevision) => {
    try {
      const full = await invoke<NoteRevision>("get_note_revision", { id: rev.id });
      setSelectedRevision(full || rev);
    } catch (err) {
      console.error("Failed to fetch revision:", err);
    }
  }, []);

  const handleConfirmRestore = useCallback((id: string) => {
    setConfirmRestoreId(id);
  }, []);

  const handleRestoreRevision = useCallback(async () => {
    if (!confirmRestoreId) return;
    setRestoringRevisionId(confirmRestoreId);
    try {
      const restored: CampaignNote = await invoke("restore_note_revision", {
        id: confirmRestoreId,
      });
      setConfirmRestoreId(null);
      setSelectedRevision(null);
      if (restored) {
        setEditTitle(restored.title);
        setEditContent(restored.content);
        setEditFrontmatter(restored.frontmatter);
        setSelectedNoteId(restored.id);
      }
      if (currentNote?.id) {
        await loadRevisions(currentNote.id);
      }
    } catch (err) {
      console.error("Failed to restore revision:", err);
    } finally {
      setRestoringRevisionId(null);
    }
  }, [confirmRestoreId, currentNote, loadRevisions, setEditTitle, setEditContent, setEditFrontmatter, setSelectedNoteId]);

  const effectiveNotes = useMemo(() => {
    if (notes) return notes;
    if (notesByFolder) {
      return Object.values(notesByFolder).flat();
    }
    return [];
  }, [notes, notesByFolder]);

  const effectiveFolders = useMemo(() => {
    if (discoveredFolders && discoveredFolders.length > 0) return discoveredFolders;
    if (notesByFolder) {
      return Object.keys(notesByFolder);
    }
    return [];
  }, [discoveredFolders, notesByFolder]);

  useEffect(() => {
    invoke<TemplateEntry[]>("list_templates")
      .then((data) => setTemplates(data || []))
      .catch((err) => console.error("Failed loading templates:", err));
  }, [currentNote?.id]);

  const activeTemplate = (templates || []).find(
    (t) => t.name.toLowerCase() === (editFrontmatter.type || "").toLowerCase()
  );

  const templatePropKeys = activeTemplate
    ? Object.keys(activeTemplate.properties)
    : [];

  const otherFrontmatterKeys = Object.keys(editFrontmatter).filter(
    (key) =>
      key !== "type" &&
      key !== "tags" &&
      !templatePropKeys.includes(key) &&
      ![
        "source_type",
        "source_title",
        "source_author",
        "source_url",
        "source_date",
        "source_id",
      ].includes(key),
  );

  return (
    <div
      className="view-container"
      data-od-id="vault-view"
      style={{ padding: 0, overflow: "hidden" }}
    >
      <div style={{ display: "flex", width: "100%", height: "100%" }}>
        {/* Sidebar notes navigator */}
        <div
          style={{
            width: 250,
            borderRight: "1px solid var(--border)",
            height: "100%",
            flexShrink: 0,
            background: "var(--surface)",
            overflow: "hidden",
          }}
        >
          {onRunSavedSearch && (
            <SavedSearchesSection
              searches={savedSearches}
              activeId={activeSavedSearchId}
              matchCount={savedSearchMatchCount}
              onRun={onRunSavedSearch}
              onClear={onClearSavedSearch ?? (() => {})}
              onDelete={onDeleteSavedSearch ?? (() => {})}
              onSave={onSaveSavedSearch ?? (() => {})}
            />
          )}
          <VaultTree
            notes={effectiveNotes}
            discoveredFolders={effectiveFolders}
            collapsedFolders={collapsedFolders}
            onToggleFolder={(folderName) => {
              setCollapsedFolders((prev) => ({
                ...prev,
                [folderName]: !prev[folderName],
              }));
            }}
            selectedNoteId={selectedNoteId}
            onBulkTrash={onBulkTrashNotes}
            onBulkMove={onBulkMoveNotes}
            onBulkTag={onBulkTagNotes}
            onSelectNote={(noteId) => {
              setSelectedNoteId(noteId);
              const targetNote = effectiveNotes.find((n) => n.id === noteId);
              const isCanvas =
                targetNote?.frontmatter?.type === "Canvas" ||
                targetNote?.path.endsWith(".canvas.md") ||
                targetNote?.path.endsWith(".canvas");
              if (isCanvas && targetNote) {
                const parts = targetNote.path.split("/");
                parts.pop();
                const folderName = parts.join("/");
                setCurrentCanvasFolder(folderName);
                setActiveView("canvas");
              } else {
                setActiveView("vault");
              }
            }}
            onNewNote={(targetFolder, templateType) => {
              handleNewNote(targetFolder, templateType);
            }}
            onNewFolder={(parentFolder) => {
              handleNewFolder(parentFolder);
            }}
            onRenameNote={onRenameNote || (async (note, newTitle) => {
              const parts = note.path.split("/");
              parts.pop();
              const dir = parts.join("/");
              const sanitized = newTitle.trim().replace(/[\\/:*?"<>|]/g, "_");
              const newPath = dir ? `${dir}/${sanitized}.md` : `${sanitized}.md`;
              await invoke("rename_note", { oldPath: note.path, newPath });
            })}
            onRenameFolder={onRenameFolder || (async (oldFolder, newFolderName) => {
              const cleanOld = oldFolder.replace(/^\/+|\/+$/g, "");
              const parts = cleanOld.split("/");
              parts.pop();
              const parent = parts.join("/");
              const sanitized = newFolderName.trim().replace(/[\\/:*?"<>|]/g, "_");
              const newFolder = parent ? `${parent}/${sanitized}` : sanitized;
              await invoke("rename_folder", { oldFolder: cleanOld, newFolder });
            })}
            onMoveNote={onMoveNote || (async (notePath, targetFolder) => {
              await invoke("move_note", { notePath, targetFolder });
            })}
            onMoveFolder={onMoveFolder}
            onDuplicateNote={onDuplicateNote}
            onArchiveNote={onArchiveNote}
            onArchiveFolder={onArchiveFolder}
            onTrashNote={handleTrashNote}
            onTrashFolder={(folderPath) => {
              invoke("trash_folder", { folderPath }).catch(console.error);
            }}
            onChangeNoteIcon={onChangeNoteIcon}
            onRevealInFileManager={onRevealInFileManager}
            onImportFiles={onImportFiles}
            onOpenImportDialog={onOpenImportDialog}
            renderFolderDropdown={renderFolderDropdown}
            activeFolderDropdown={activeFolderDropdown}
            setActiveFolderDropdown={setActiveFolderDropdown}
          />
        </div>

        {/* Right Editor / Canvas Sheet */}
        {activeView === "canvas" ? (
          <div
            style={{
              flex: 1,
              position: "relative",
              overflow: "hidden",
            }}
          >
            <Suspense
              fallback={
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: "100%",
                    color: "var(--muted)",
                  }}
                >
                  Loading Campaign Canvas...
                </div>
              }
            >
              {currentNote && (
                <FolderCanvas
                  currentFolder={currentCanvasFolder || ""}
                  activeCanvasPath={
                    (currentNote?.frontmatter?.canvasPath as string) ||
                    currentNote?.path ||
                    ""
                  }
                  notes={notes as any[]}
                  onSelectNote={onSelectNoteFromCanvas}
                  onSelectCanvas={onSelectCanvas}
                />
              )}
            </Suspense>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "32px 40px",
              display: "flex",
              justifyContent: "center",
            }}
          >
            {currentNote ? (
              <div
                className="document-sheet"
                style={{
                  padding: "40px 48px",
                  width: "100%",
                  maxWidth: "var(--sheet-max)",
                }}
              >
                {/* Mode Toggle at top-right */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "8px",
                    marginBottom: "16px",
                  }}
                >
                  <button
                    onClick={handleNormalizeVaultMarkdown}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--fg)",
                      padding: "4px 10px",
                      borderRadius: 0,
                      fontSize: "11px",
                      fontWeight: 600,
                      fontFamily: "var(--font-body)",
                      cursor: "pointer",
                    }}
                    title="Rewrite notes with canonical wiki links"
                    data-od-id="normalize-vault-btn"
                  >
                    <Copy size={12} /> Normalize Vault
                  </button>
                  <div
                    style={{
                      display: "flex",
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: 0,
                      padding: "2px",
                    }}
                  >
                    <button
                      onClick={() => {
                        triggerImmediateSave();
                        setIsEditingNote(false);
                        setSplitMode(false);
                      }}
                      data-od-id="preview-note-btn"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: !isEditingNote
                          ? "var(--surface)"
                          : "transparent",
                        color: !isEditingNote
                          ? "var(--accent)"
                          : "var(--muted)",
                        padding: "4px 10px",
                        borderRadius: 0,
                        fontSize: "11px",
                        fontWeight: 600,
                        fontFamily: "var(--font-body)",
                        cursor: "pointer",
                      }}
                    >
                      <Eye size={12} /> Preview
                    </button>
                    <button
                      onClick={() => {
                        setIsEditingNote(true);
                        setSplitMode(false);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: isEditingNote && !splitMode
                          ? "var(--surface)"
                          : "transparent",
                        color: isEditingNote && !splitMode
                          ? "var(--accent)"
                          : "var(--muted)",
                        padding: "4px 10px",
                        borderRadius: 0,
                        fontSize: "11px",
                        fontWeight: 600,
                        fontFamily: "var(--font-body)",
                        cursor: "pointer",
                      }}
                      data-od-id="edit-note-btn"
                    >
                      <PenLine size={12} /> Edit
                    </button>
                    <button
                      onClick={() => {
                        setIsEditingNote(true);
                        setSplitMode(true);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: isEditingNote && splitMode
                          ? "var(--surface)"
                          : "transparent",
                        color: isEditingNote && splitMode
                          ? "var(--accent)"
                          : "var(--muted)",
                        padding: "4px 10px",
                        borderRadius: 0,
                        fontSize: "11px",
                        fontWeight: 600,
                        fontFamily: "var(--font-body)",
                        cursor: "pointer",
                      }}
                      data-od-id="split-note-btn"
                    >
                      <Columns2 size={12} /> Split
                    </button>
                  </div>

                  <button
                    className="btn btn-sm"
                    onClick={handleToggleHistory}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "4px 10px",
                      borderRadius: 0,
                      fontSize: "11px",
                      background: historyOpen ? "var(--surface)" : undefined,
                      color: historyOpen ? "var(--accent)" : "var(--fg)",
                    }}
                    title="View note history"
                    data-testid="history-btn"
                    data-od-id="history-btn"
                  >
                    <History size={12} /> History
                  </button>

                  {handleGenerateImageFromNote && currentNote && (
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        triggerImmediateSave();
                        handleGenerateImageFromNote(
                          currentNote.title,
                          currentNote.content,
                        );
                      }}
                      disabled={isGeneratingImage}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "4px 10px",
                        borderRadius: 0,
                        fontSize: "11px",
                      }}
                      title="Generate an image from this note's content"
                      data-od-id="illustrate-note-btn"
                    >
                      <ImageIcon size={12} /> Illustrate
                    </button>
                  )}

                  <button
                    className="btn btn-sm"
                    onClick={() => handleTrashNote(currentNote.path)}
                    style={{
                      color: "var(--danger)",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "4px 10px",
                      borderRadius: 0,
                      fontSize: "11px",
                    }}
                    title="Trash this note"
                    data-od-id="trash-note-btn"
                  >
                    <Trash2 size={12} /> Trash Note
                  </button>
                </div>

                {historyOpen && currentNote && (
                  <div
                    data-testid="history-panel"
                    data-od-id="history-panel"
                    style={{
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      padding: "12px",
                      marginBottom: "16px",
                      maxHeight: "280px",
                      overflowY: "auto",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "8px",
                      }}
                    >
                      <strong style={{ fontSize: "13px" }}>History</strong>
                      <button
                        className="btn btn-sm"
                        onClick={() => setHistoryOpen(false)}
                        style={{ fontSize: "11px", cursor: "pointer" }}
                      >
                        Close
                      </button>
                    </div>
                    {revisions.length === 0 ? (
                      <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                        No revisions history for this note.
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "12px" }}>
                        <div style={{ width: "180px", flexShrink: 0 }}>
                          {revisions.map((rev) => (
                            <button
                              key={rev.id}
                              aria-label={`Revision from ${new Date(rev.created_at).toLocaleString()}`}
                              onClick={() => handleSelectRevision(rev)}
                              style={{
                                display: "block",
                                width: "100%",
                                textAlign: "left",
                                padding: "6px 8px",
                                marginBottom: "4px",
                                fontSize: "11px",
                                border:
                                  selectedRevision?.id === rev.id
                                    ? "1px solid var(--accent)"
                                    : "1px solid var(--border)",
                                background:
                                  selectedRevision?.id === rev.id
                                    ? "var(--bg)"
                                    : "transparent",
                                cursor: "pointer",
                              }}
                            >
                              {new Date(rev.created_at * 1000).toLocaleString()}
                            </button>
                          ))}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          {selectedRevision ? (
                            <>
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  marginBottom: "8px",
                                }}
                              >
                                <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                                  {new Date(selectedRevision.created_at * 1000).toLocaleString()}
                                </span>
                                <button
                                  className="btn btn-sm"
                                  onClick={() => handleConfirmRestore(selectedRevision.id)}
                                  disabled={restoringRevisionId === selectedRevision.id}
                                  style={{ fontSize: "11px", cursor: "pointer" }}
                                >
                                  {restoringRevisionId === selectedRevision.id
                                    ? "Restoring…"
                                    : "Restore this version"}
                                </button>
                              </div>
                              <div
                                style={{
                                  fontFamily: "var(--font-mono)",
                                  fontSize: "11px",
                                  border: "1px solid var(--border)",
                                  padding: "8px",
                                  maxHeight: "180px",
                                  overflowY: "auto",
                                }}
                              >
                                {(() => {
                                  const result = diffLines(
                                    currentNote.content,
                                    selectedRevision.content,
                                  );
                                  if (result.hunks.length === 0) {
                                    return (
                                      <div style={{ color: "var(--muted)" }}>
                                        No changes from current version.
                                      </div>
                                    );
                                  }
                                  return result.hunks.map((hunk, idx) => (
                                    <div
                                      key={idx}
                                      style={{
                                        border: "1px solid var(--border)",
                                        marginBottom: "6px",
                                      }}
                                    >
                                      {hunk.leftLines.map((line, i) => (
                                        <div
                                          key={`l-${i}`}
                                          style={{
                                            padding: "2px 4px",
                                            background:
                                              "color-mix(in srgb, var(--danger) 12%, transparent)",
                                            color: "var(--danger)",
                                            whiteSpace: "pre-wrap",
                                          }}
                                        >
                                          − {line}
                                        </div>
                                      ))}
                                      {hunk.rightLines.map((line, i) => (
                                        <div
                                          key={`r-${i}`}
                                          style={{
                                            padding: "2px 4px",
                                            background:
                                              "color-mix(in srgb, var(--success) 12%, transparent)",
                                            color: "var(--success)",
                                            whiteSpace: "pre-wrap",
                                          }}
                                        >
                                          + {line}
                                        </div>
                                      ))}
                                    </div>
                                  ));
                                })()}
                              </div>
                            </>
                          ) : (
                            <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                              Select a revision to compare with the current note.
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isEditingNote ? (
                  <div>
                    {/* Title Edit */}
                    <div style={{ marginBottom: "16px" }}>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        style={{
                          fontFamily: "var(--font-display)",
                          fontSize: "36px",
                          lineHeight: "1.1",
                          letterSpacing: "-0.02em",
                          fontWeight: 600,
                          border: "none",
                          outline: "none",
                          background: "transparent",
                          color: "var(--fg)",
                          width: "100%",
                          padding: "0 0 6px 0",
                          borderBottom: "1px dashed var(--border)",
                        }}
                        placeholder="Note Title"
                      />
                    </div>

                    {/* Frontmatter Metadata Properties */}
                    <details
                      style={{
                        marginBottom: "20px",
                        border: "1px solid var(--border)",
                        borderRadius: 0,
                        padding: "10px 14px",
                        background: "var(--surface)",
                      }}
                    >
                      <summary
                        style={{
                          fontSize: "11px",
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                          color: "var(--muted)",
                          fontWeight: 600,
                          cursor: "pointer",
                          outline: "none",
                        }}
                      >
                        Metadata properties
                      </summary>
                      <div
                        style={{
                          marginTop: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <label
                            style={{
                              fontSize: "12px",
                              width: "100px",
                              color: "var(--muted)",
                            }}
                          >
                            Type:
                          </label>
                          <input
                            type="text"
                            value={editFrontmatter.type || ""}
                            onChange={(e) =>
                              setEditFrontmatter((prev) => ({
                                ...prev,
                                type: e.target.value,
                              }))
                            }
                            style={{
                              flex: 1,
                              padding: "4px 8px",
                              fontSize: "12px",
                              background: "var(--bg)",
                              border: "1px solid var(--border)",
                              borderRadius: 0,
                              color: "var(--fg)",
                            }}
                          />
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <label
                            style={{
                              fontSize: "12px",
                              width: "100px",
                              color: "var(--muted)",
                            }}
                          >
                            Tags:
                          </label>
                          <input
                            type="text"
                            value={Array.isArray(editFrontmatter.tags)
                              ? editFrontmatter.tags.join(", ")
                              : String(editFrontmatter.tags ?? "")}
                            onChange={(e) =>
                              setEditFrontmatter((prev) => ({
                                ...prev,
                                tags: e.target.value
                                  .split(",")
                                  .map((t) => t.trim())
                                  .filter(Boolean),
                              }))
                            }
                            style={{
                              flex: 1,
                              padding: "4px 8px",
                              fontSize: "12px",
                              background: "var(--bg)",
                              border: "1px solid var(--border)",
                              borderRadius: 0,
                              color: "var(--fg)",
                            }}
                          />
                        </div>

                        {/* Provenance fields */}
                        <div
                          style={{
                            borderTop: "1px solid var(--border)",
                            paddingTop: "8px",
                            marginTop: "4px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              textTransform: "uppercase",
                              letterSpacing: "0.08em",
                              color: "var(--muted)",
                              display: "block",
                              marginBottom: "8px",
                            }}
                          >
                            Provenance
                          </span>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <label
                              style={{
                                fontSize: "12px",
                                width: "100px",
                                color: "var(--muted)",
                              }}
                            >
                              Source type:
                            </label>
                            <select
                              value={
                                typeof editFrontmatter.source_type === "string"
                                  ? editFrontmatter.source_type
                                  : ""
                              }
                              onChange={(e) =>
                                setEditFrontmatter((prev) => ({
                                  ...prev,
                                  source_type: e.target.value,
                                }))
                              }
                              style={{
                                flex: 1,
                                padding: "4px 8px",
                                fontSize: "12px",
                                background: "var(--bg)",
                                border: "1px solid var(--border)",
                                borderRadius: 0,
                                color: "var(--fg)",
                              }}
                            >
                              <option value="">— none —</option>
                              {provenanceTaxonomy.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.label.toLowerCase()}
                                </option>
                              ))}
                              <option value="custom">custom</option>
                            </select>
                          </div>
                          {[
                            ["source_title", "Source title:"],
                            ["source_author", "Source author:"],
                            ["source_url", "Source URL:"],
                            ["source_date", "Source date:"],
                          ].map(([key, label]) => (
                            <div
                              key={key}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                              }}
                            >
                              <label
                                style={{
                                  fontSize: "12px",
                                  width: "100px",
                                  color: "var(--muted)",
                                }}
                              >
                                {label}
                              </label>
                              <input
                                type="text"
                                value={
                                  editFrontmatter[key] !== undefined
                                    ? String(editFrontmatter[key])
                                    : ""
                                }
                                onChange={(e) =>
                                  setEditFrontmatter((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                style={{
                                  flex: 1,
                                  padding: "4px 8px",
                                  fontSize: "12px",
                                  background: "var(--bg)",
                                  border: "1px solid var(--border)",
                                  borderRadius: 0,
                                  color: "var(--fg)",
                                }}
                              />
                            </div>
                          ))}
                        </div>

                        {/* Template defined property controls */}
                        {activeTemplate &&
                          Object.entries(activeTemplate.properties).map(
                            ([key, propDef]) => {
                              if (propDef.type === "number") {
                                return (
                                  <div
                                    key={key}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "8px",
                                    }}
                                  >
                                    <label
                                      style={{
                                        fontSize: "12px",
                                        width: "100px",
                                        color: "var(--muted)",
                                        textTransform: "capitalize",
                                      }}
                                    >
                                      {key}:
                                    </label>
                                    <input
                                      type="number"
                                      value={
                                        editFrontmatter[key] !== undefined
                                          ? editFrontmatter[key]
                                          : (propDef.default ?? "")
                                      }
                                      onChange={(e) =>
                                        setEditFrontmatter((prev) => ({
                                          ...prev,
                                          [key]:
                                            e.target.value === ""
                                              ? ""
                                              : Number(e.target.value),
                                        }))
                                      }
                                      style={{
                                        flex: 1,
                                        padding: "4px 8px",
                                        fontSize: "12px",
                                        background: "var(--bg)",
                                        border: "1px solid var(--border)",
                                        borderRadius: 0,
                                        color: "var(--fg)",
                                      }}
                                    />
                                  </div>
                                );
                              }
                              if (propDef.type === "boolean") {
                                return (
                                  <div
                                    key={key}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "8px",
                                    }}
                                  >
                                    <label
                                      style={{
                                        fontSize: "12px",
                                        width: "100px",
                                        color: "var(--muted)",
                                        textTransform: "capitalize",
                                      }}
                                    >
                                      {key}:
                                    </label>
                                    <input
                                      type="checkbox"
                                      checked={
                                        editFrontmatter[key] !== undefined
                                          ? Boolean(editFrontmatter[key])
                                          : Boolean(propDef.default)
                                      }
                                      onChange={(e) =>
                                        setEditFrontmatter((prev) => ({
                                          ...prev,
                                          [key]: e.target.checked,
                                        }))
                                      }
                                      style={{
                                        accentColor: "var(--accent)",
                                      }}
                                    />
                                  </div>
                                );
                              }
                              return (
                                <div
                                  key={key}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                  }}
                                >
                                  <label
                                    style={{
                                      fontSize: "12px",
                                      width: "100px",
                                      color: "var(--muted)",
                                      textTransform: "capitalize",
                                    }}
                                  >
                                    {key}:
                                  </label>
                                  <input
                                    type="text"
                                    value={
                                      editFrontmatter[key] !== undefined
                                        ? editFrontmatter[key]
                                        : (propDef.default ?? "")
                                    }
                                    onChange={(e) =>
                                      setEditFrontmatter((prev) => ({
                                        ...prev,
                                        [key]: e.target.value,
                                      }))
                                    }
                                    style={{
                                      flex: 1,
                                      padding: "4px 8px",
                                      fontSize: "12px",
                                      background: "var(--bg)",
                                      border: "1px solid var(--border)",
                                      borderRadius: 0,
                                      color: "var(--fg)",
                                    }}
                                  />
                                </div>
                              );
                            }
                          )}

                        {/* Fallback inputs for unspecified frontmatter keys */}
                        {otherFrontmatterKeys.map((key) => (
                          <div
                            key={key}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <label
                              style={{
                                fontSize: "12px",
                                width: "100px",
                                color: "var(--muted)",
                                textTransform: "capitalize",
                              }}
                            >
                              {key}:
                            </label>
                            <input
                              type="text"
                              value={
                                editFrontmatter[key] !== undefined
                                  ? typeof editFrontmatter[key] === "object"
                                    ? JSON.stringify(editFrontmatter[key])
                                    : String(editFrontmatter[key])
                                  : ""
                              }
                              onChange={(e) =>
                                setEditFrontmatter((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              style={{
                                flex: 1,
                                padding: "4px 8px",
                                fontSize: "12px",
                                background: "var(--bg)",
                                border: "1px solid var(--border)",
                                borderRadius: 0,
                                color: "var(--fg)",
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </details>

                    {/* Markdown Editor / Split Pane */}
                    {splitMode ? (
                      <div
                        style={{
                          display: "flex",
                          gap: "24px",
                          alignItems: "stretch",
                          minHeight: "550px",
                          marginBottom: "20px",
                        }}
                      >
                        {/* Left: Editor Pane */}
                        <div
                          style={{
                            flex: 1,
                            minWidth: 0,
                            display: "flex",
                            flexDirection: "column",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "8px",
                              marginBottom: "8px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "11px",
                                fontWeight: 600,
                                color: "var(--muted)",
                                textTransform: "uppercase",
                                letterSpacing: "0.06em",
                              }}
                            >
                              Markdown Editor
                            </div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              {revisePromptOpen ? (
                                <>
                                  <input
                                    value={reviseInstruction}
                                    onChange={(e) =>
                                      setReviseInstruction(e.target.value)
                                    }
                                    placeholder="e.g. tighten the prose"
                                    aria-label="Revise instruction"
                                    style={{
                                      padding: "4px 8px",
                                      fontSize: "12px",
                                      background: "var(--bg)",
                                      border: "1px solid var(--border)",
                                      borderRadius: 0,
                                      color: "var(--fg)",
                                      width: "180px",
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") void handleRevise();
                                    }}
                                  />
                                  <button
                                    className="btn btn-sm"
                                    type="button"
                                    onClick={() => void handleRevise()}
                                    disabled={isRevising}
                                    style={{
                                      fontSize: "11px",
                                      cursor: "pointer",
                                    }}
                                  >
                                    {isRevising ? "Revising…" : "Go"}
                                  </button>
                                  <button
                                    className="btn btn-sm"
                                    type="button"
                                    onClick={() => setRevisePromptOpen(false)}
                                    style={{
                                      fontSize: "11px",
                                      cursor: "pointer",
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    className="btn btn-sm"
                                    type="button"
                                    onClick={() => setRevisePromptOpen(true)}
                                    style={{ fontSize: "11px", cursor: "pointer" }}
                                    data-od-id="editor-revise"
                                  >
                                    Revise…
                                  </button>
                                  <button
                                    className="btn btn-sm"
                                    type="button"
                                    onClick={() => void handleHumanise()}
                                    style={{ fontSize: "11px", cursor: "pointer" }}
                                    data-od-id="editor-humanise"
                                  >
                                    Humanise
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <Suspense
                            fallback={
                              <div
                                style={{
                                  width: "100%",
                                  height: "500px",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  border: "1px solid var(--border)",
                                  borderRadius: 0,
                                  background: "var(--surface)",
                                  color: "var(--muted)",
                                  fontSize: "13px",
                                }}
                              >
                                Loading markdown editor...
                              </div>
                            }
                          >
                            <MarkdownEditor
                              value={editContent}
                              onChange={setEditContent}
                              notes={notes}
                              activeNotePath={currentNote.path}
                              height="500px"
                            />
                          </Suspense>
                          <div
                            style={{
                              fontSize: "11px",
                              color: "var(--muted)",
                              fontStyle: "italic",
                              borderTop: "1px solid var(--border)",
                              paddingTop: "8px",
                              marginTop: "8px",
                            }}
                          >
                            ● Auto-saving in background...
                          </div>
                        </div>

                        {/* Right: Live Preview Pane */}
                        <div
                          style={{
                            flex: 1,
                            minWidth: 0,
                            borderLeft: "1px solid var(--border)",
                            paddingLeft: "24px",
                            display: "flex",
                            flexDirection: "column",
                          }}
                        >
                          <div
                            style={{
                              fontSize: "11px",
                              fontWeight: 600,
                              color: "var(--muted)",
                              textTransform: "uppercase",
                              letterSpacing: "0.06em",
                              marginBottom: "8px",
                            }}
                          >
                            Live Preview
                          </div>
                          <div
                            className="doc-title"
                            style={{
                              wordBreak: "break-word",
                              fontSize: "20px",
                              marginBottom: "8px",
                            }}
                          >
                            {editTitle || currentNote.title}
                          </div>
                          <div
                            className="doc-meta"
                            style={{ marginBottom: "12px" }}
                          >
                            {Boolean(
                              editFrontmatter.type ||
                                currentNote.frontmatter.type,
                            ) && (
                              <span className="doc-meta-tag">
                                {String(
                                  editFrontmatter.type ||
                                    currentNote.frontmatter.type,
                                ).toUpperCase()}
                              </span>
                            )}
                            <span className="doc-meta-tag">
                              {currentNote.path}
                            </span>
                          </div>
                          <div
                            className="doc-body"
                            style={{
                              flex: 1,
                              minWidth: 0,
                              overflowY: "auto",
                              background: "var(--surface)",
                              padding: "16px",
                              border: "1px solid var(--border)",
                              maxHeight: "500px",
                            }}
                          >
                            {renderMarkdown(editContent)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div style={{ marginBottom: "20px" }}>
                          <Suspense
                            fallback={
                              <div
                                style={{
                                  width: "100%",
                                  height: "400px",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  border: "1px solid var(--border)",
                                  borderRadius: 0,
                                  background: "var(--surface)",
                                  color: "var(--muted)",
                                  fontSize: "13px",
                                }}
                              >
                                Loading markdown editor...
                              </div>
                            }
                          >
                            <MarkdownEditor
                              value={editContent}
                              onChange={setEditContent}
                              notes={notes}
                              activeNotePath={currentNote.path}
                            />
                          </Suspense>
                        </div>

                        <div
                          style={{
                            fontSize: "11px",
                            color: "var(--muted)",
                            fontStyle: "italic",
                            borderTop: "1px solid var(--border)",
                            paddingTop: "8px",
                          }}
                        >
                          ● Auto-saving in background...
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div>
                    <div
                      className="doc-title"
                      style={{ wordBreak: "break-word" }}
                    >
                      {currentNote.title}
                    </div>
                    <div className="doc-meta">
                      {Boolean(currentNote.frontmatter.type) && (
                        <span className="doc-meta-tag">
                          {String(currentNote.frontmatter.type).toUpperCase()}
                        </span>
                      )}
                      <span className="doc-meta-tag">
                        {currentNote.path}
                      </span>
                      {parseNoteTags(currentNote).map((t) => (
                          <span key={t} className="doc-meta-tag tag-pill">
                            #{t}
                          </span>
                        ))}
                    </div>
                    <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
                      <div className="doc-body" style={{ flex: 1, minWidth: 0 }}>
                        {renderMarkdown(currentNote.content)}
                      </div>
                      <NoteOutline content={currentNote.content} />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--muted)",
                  fontSize: "13px",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div>No note selected.</div>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => handleNewNote()}
                  data-od-id="vault-create-first-note-btn"
                >
                  Create your first Note
                </button>
              </div>
            )}
          </div>
        )}
        <CoWriterDiff
          open={reviseOpen}
          leftText={reviseLeft}
          rightText={reviseRight}
          onAccept={(result) => setEditContent(result)}
          onClose={() => setReviseOpen(false)}
        />
        <ConfirmModal
          open={Boolean(confirmRestoreId)}
          message="Restore this revision? Current note content will be overwritten."
          onConfirm={handleRestoreRevision}
          onCancel={() => setConfirmRestoreId(null)}
        />
      </div>
    </div>
  );
};

export default CampaignVaultView;
