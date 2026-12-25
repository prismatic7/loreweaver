import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOnClickOutside } from "usehooks-ts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./App.css";
import { DocumentTabs } from "./components/DocumentTabs";
import { useDocumentTabs } from "./hooks/useDocumentTabs";
import { useNavigationHistory } from "./hooks/useNavigationHistory";
import { loadLastView, saveLastView } from "./utils/restoreLastView";

import { DashboardView } from "./components/DashboardView";
import { LiminalView } from "./components/LiminalView";
import { SettingsView } from "./components/SettingsView";
import { TrashView } from "./components/TrashView";
import { RulesView } from "./components/RulesView";
import { AiView } from "./components/AiView";
import { CampaignVaultView } from "./components/CampaignVaultView";
import { CharacterSheetView } from "./components/CharacterSheetView";
import { MapBuilderView } from "./components/MapBuilderView";
import { EntityGraphView } from "./components/EntityGraphView";
import { TimelineView } from "./components/TimelineView";
import { AppShell, type AppView } from "./components/AppShell";
import { RightDrawer, type RightDrawerTab } from "./components/RightDrawer";
import { SettingsRightPanel } from "./components/SettingsRightPanel";
import {
  ConfirmModal,
  PromptModal,
  AlertModal,
  IngestModal,
  NewRuleModal,
  NewVaultModal,
  ContextMenu,
} from "./components/Modals";

import { useVault } from "./hooks/useVault";
import { useWorld } from "./hooks/useWorld";
import { useNotes } from "./hooks/useNotes";
import { useRules } from "./hooks/useRules";
import { useSearch } from "./hooks/useSearch";
import { useAgent } from "./hooks/useAgent";
import { usePlugins } from "./hooks/usePlugins";
import { useUndo } from "./hooks/useUndo";
import { useProviderStatus } from "./hooks/useProviderStatus";
import { useEmbeddingStatus } from "./hooks/useEmbeddingStatus";
import { useRunMode } from "./hooks/useRunMode";
import { useInitiative } from "./hooks/useInitiative";
import { useSessionLedger } from "./hooks/useSessionLedger";
import { useContinuity } from "./hooks/useContinuity";
import { useSnapshots } from "./hooks/useSnapshots";
import { useSavedSearches } from "./hooks/useSavedSearches";
import { useCrossWorldSearch } from "./hooks/useCrossWorldSearch";
import { useActivityLog } from "./hooks/useActivityLog";
import { ActivityCentre } from "./components/ActivityCentre";
import type { CrossWorldHit } from "./bindings";
import { useSettings } from "./hooks/useSettings";
import { useDialogs } from "./hooks/useDialogs";
import { useMarkdownRender } from "./hooks/useMarkdownRender";
import { useIngest } from "./hooks/useIngest";
import { useFolderActions } from "./hooks/useFolderActions";
import { useSessionTools } from "./hooks/useSessionTools";
import { useVaultActions } from "./hooks/useVaultActions";
import { useCaptureInbox } from "./hooks/useCaptureInbox";
import { findBacklinks } from "./utils/links";

import { RuleEntry, SearchResult, WebClip, WorldInfo } from "./types";
import type { BulkResult } from "./bindings";
import { CommandPalette, type PaletteSelection } from "./components/CommandPalette";
import { type Intent } from "./utils/intent";
import { StatusStrip } from "./components/StatusStrip";
import { RunModeView } from "./components/RunModeView";
import { ContinuityView } from "./components/ContinuityView";
import { TimeMachineView } from "./components/TimeMachineView";
import { Toast, useToast } from "./components/Toast";

// Views offered by the Ctrl/Cmd+K palette, in nav order.
const PALETTE_VIEWS: Array<{ id: AppView; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "vault", label: "Vault" },
  { id: "run", label: "Run Mode" },
  { id: "rules", label: "Rules" },
  { id: "ai", label: "AI & Generations" },
  { id: "canvas", label: "Folder Canvas" },
  { id: "character-sheets", label: "Character Sheets" },
  { id: "map", label: "Map Builder" },
  { id: "graph", label: "Entity Graph" },
  { id: "timeline", label: "Timeline" },
  { id: "continuity", label: "Continuity" },
  { id: "time-machine", label: "Time Machine" },
  { id: "trash", label: "Trash" },
  { id: "settings", label: "Settings" },
];

function App() {
  const [activeView, setActiveView] = useState<AppView>("dashboard");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [recentNoteIds, setRecentNoteIds] = useState<string[]>([]);
  const [presentationMode, setPresentationMode] = useState(false);

  const { vaultPath, vaults, switchVault, refreshVaultPath, getVaultLabel, loadVaults } = useVault();
  const { noteTypes, provenanceTaxonomy } = useWorld(vaultPath);
  const [worlds, setWorlds] = useState<WorldInfo[]>([]);
  const undo = useUndo();
  const runMode = useRunMode(vaultPath);
  const initiative = useInitiative(vaultPath);
  const ledger = useSessionLedger(vaultPath);
  const continuity = useContinuity(vaultPath);
  const snapshots = useSnapshots(vaultPath);
  // Stable callbacks for the memoised handlers below (the hook object itself is
  // rebuilt on every render).
  const { create: takeSnapshot, restore: restoreSnapshot } = snapshots;
  const {
    notes,
    notesByFolder,
    selectedNoteId,
    setSelectedNoteId,
    currentNote,
    isEditingNote,
    setIsEditingNote,
    editTitle,
    setEditTitle,
    editContent,
    setEditContent,
    editFrontmatter,
    setEditFrontmatter,
    trashedNotes,
    discoveredFolders,
    currentCanvasFolder,
    setCurrentCanvasFolder,
    activeEditingNoteIdRef,
    loadNotes,
    loadTrashNotes,
    loadFolders,
    saveNote,
    immediateSave,
    trashNote,
    restoreNote,
    deleteTrashedNote,
    emptyTrash,
    handleNewNote,
    createFolder: _createFolder,
    renameNote,
    renameFolder,
    moveNote,
    moveFolder,
    duplicateNote,
    archiveNote,
    archiveFolder,
    changeNoteIcon,
    revealInFileManager,
    importFiles,
    trashFolder,
    normalizeCampaignMarkdown,
  } = useNotes(vaultPath, undo.pushUndo);
  // Saved searches are derived from the loaded notes, so they must come after
  // `useNotes` — a filter-kind search never touches the backend to run.
  const savedSearches = useSavedSearches(notes, vaultPath);
  const crossWorld = useCrossWorldSearch();
  const activity = useActivityLog();
  const [crossWorldScope, setCrossWorldScope] = useState(false);
  // A note to open once a world switch has finished loading the new vault.
  const pendingOpenRef = useRef<string | null>(null);
  // While a smart folder is active the vault tree shows only its matches. An
  // unresolved full-text search shows nothing rather than everything: "no
  // filter" and "filter still resolving" must not look identical.
  const vaultNotes = savedSearches.active ? (savedSearches.results ?? []) : notes;
  const documentTabs = useDocumentTabs(vaultPath, notes);
  const navigationHistory = useNavigationHistory(vaultPath);
  const navigationHistoryRef = useRef(navigationHistory);
  useEffect(() => {
    navigationHistoryRef.current = navigationHistory;
  }, [navigationHistory]);
  const {
    rules,
    setRules,
    rulesByFolder,
    selectedRuleId,
    setSelectedRuleId,
    currentRule,
    isEditingRule,
    setIsEditingRule,
    editRuleTitle,
    setEditRuleTitle,
    editRulePath,
    setEditRulePath,
    editRuleCategory,
    setEditRuleCategory,
    editRuleSource,
    setEditRuleSource,
    editRuleContent,
    setEditRuleContent,
    loadRules,
    handleNewRule,
    handleNewRuleFolder,
    handleInsertRuleImage,
    deleteRule,
    deleteRulesFolder,
  } = useRules(vaultPath);
  const {
    searchQuery,
    setSearchQuery,
    isSearchOpen,
    setIsSearchOpen,
    searchResults,
    searchExpanded,
  } = useSearch(notes, rules);
  const {
    theme,
    setTheme,
    settingsTab,
    setSettingsTab,
    register,
    handleSubmit,
    setValue,
    watch,
    errors,
    isDirty,
    isValid,
    loadSettings,
    handleSaveSettings,
    llmProvider,
    llmModel,
    llmApiKey,
    llmBaseUrl,
    llmTemperature,
    imageProvider,
    imageModel,
    imageApiKey,
    imageBaseUrl,
    ttsProvider,
    ttsApiKey,
    ttsVoice,
    ttsBaseUrl,
    sttProvider,
    sttApiKey,
    sttBaseUrl,
  } = useSettings();
  const providerStatus = useProviderStatus(llmProvider, llmBaseUrl, llmApiKey);
  const embeddingReady = useEmbeddingStatus();
  const {
    pluginsList,
    handleRollCharacterSheet,
    handleEvaluateEncounterThreat,
    handleInitiativeTracker,
    handleEncounterBuilder,
    scaffoldPlugin,
  } = usePlugins(vaultPath);

  const {
    confirmDialog,
    setConfirmDialog,
    promptDialog,
    setPromptDialog,
    alertDialog,
    setAlertDialog,
    pendingConfirm,
    setPendingConfirm,
    alert,
    showPrompt,
    confirm,
  } = useDialogs();

  const { toast, showToast, dismissToast } = useToast();

  // True when the current note has edits that have not yet been persisted.
  // Mirrors the dirty check inside immediateSave() so the navigation guard and
  // the autosave agree on what counts as "unsaved".
  const hasUnsavedChanges = useMemo(() => {
    if (!currentNote || !isEditingNote) return false;
    const normalizedContent = normalizeCampaignMarkdown(editContent);
    return (
      editTitle !== currentNote.title ||
      normalizedContent !== currentNote.content ||
      JSON.stringify(editFrontmatter) !== JSON.stringify(currentNote.frontmatter)
    );
  }, [currentNote, isEditingNote, editTitle, editContent, editFrontmatter, normalizeCampaignMarkdown]);

  // Tracks whether the user has navigated within the current vault. Restore
  // last view only runs when this is false for a given vault, so switching
  // worlds still allows each world's own saved view to be restored once.
  const hasNavigatedForVaultRef = useRef<Set<string>>(new Set());

  // Unsaved-changes guard for the map builder. When the map is dirty and the
  // user tries to leave the map view, route through a Save / Discard / Cancel
  // prompt instead of silently discarding.
  const [mapDirty, setMapDirty] = useState(false);
  const [mapSave, setMapSave] = useState<(() => Promise<boolean>) | null>(null);
  const [pendingMapNav, setPendingMapNav] = useState<{ view: AppView; noteId?: string } | null>(null);
  const [showMapGuard, setShowMapGuard] = useState(false);

  // Single guarded navigation primitive used by Back, Forward, tabs, close and
  // any internal view/note change. The guard runs before any of the navigation
  // state mutates, and history/tabs are only updated after the guard passes.
  const navigateTo = useCallback(
    (options: {
      view: AppView;
      noteId?: string;
      skipHistory?: boolean;
      historyAction?: "back" | "forward";
      bypassMapGuard?: boolean;
    }) => {
      const { view, noteId, skipHistory, historyAction, bypassMapGuard } = options;

      const commit = () => {
        if (noteId) {
          const note = notes.find((n) => n.id === noteId);
          if (note) documentTabs.openTab(note);
          setSelectedNoteId(noteId);
        }
        setActiveView(view);
        saveLastView(vaultPath, view, noteId ?? selectedNoteId ?? null);
        hasNavigatedForVaultRef.current.add(vaultPath);

        if (historyAction === "back") {
          navigationHistory.back();
        } else if (historyAction === "forward") {
          navigationHistory.forward();
        } else if (!skipHistory) {
          navigationHistory.push({ view, noteId: noteId ?? selectedNoteId ?? null });
        }
      };

      if (!bypassMapGuard && activeView === "map" && mapDirty && view !== "map") {
        setPendingMapNav({ view, noteId });
        setShowMapGuard(true);
        return;
      }

      if (hasUnsavedChanges && noteId !== selectedNoteId) {
        confirm("You have unsaved changes. Leave without saving?", () => {
          commit();
        });
        return;
      }

      commit();
    },
    [
      activeView,
      mapDirty,
      hasUnsavedChanges,
      selectedNoteId,
      notes,
      documentTabs,
      setActiveView,
      setSelectedNoteId,
      vaultPath,
      navigationHistory,
      confirm,
    ],
  );

  const guardedSetActiveView = useCallback(
    (view: AppView) => navigateTo({ view }),
    [navigateTo],
  );

  const guardedSetSelectedNoteId = useCallback(
    (id: string) => navigateTo({ view: activeView, noteId: id }),
    [navigateTo, activeView],
  );

  const requestViewChange = useCallback(
    (next: AppView) => {
      navigateTo({ view: next });
    },
    [navigateTo],
  );

  const handleMapGuardDiscard = () => {
    const target = pendingMapNav;
    setShowMapGuard(false);
    setPendingMapNav(null);
    if (target) {
      navigateTo({ view: target.view, noteId: target.noteId, bypassMapGuard: true });
    }
  };

  const handleMapGuardSave = async () => {
    if (mapSave) {
      const ok = await mapSave();
      if (!ok) return; // save failed — stay on the map
    }
    const target = pendingMapNav;
    setShowMapGuard(false);
    setPendingMapNav(null);
    if (target) {
      navigateTo({ view: target.view, noteId: target.noteId, bypassMapGuard: true });
    }
  };

  const handleMapGuardCancel = () => {
    setShowMapGuard(false);
    setPendingMapNav(null);
  };

  // --- Increment D1: keyboard-first navigation ---
  // Track recently opened notes for the palette's empty-query list.
  useEffect(() => {
    if (!selectedNoteId) return;
    setRecentNoteIds((prev) => [selectedNoteId, ...prev.filter((id) => id !== selectedNoteId)].slice(0, 8));
  }, [selectedNoteId]);

  const handlePaletteSelect = useCallback(
    (selection: PaletteSelection) => {
      if (selection.kind === "undo") {
        void undo.undo();
        return;
      }
      if (selection.kind === "redo") {
        void undo.redo();
        return;
      }
      if (selection.kind === "view") {
        requestViewChange(selection.id as AppView);
      } else {
        const note = notes.find((n) => n.id === selection.id);
        if (note) {
          guardedSetSelectedNoteId(note.id);
          guardedSetActiveView("vault");
        }
      }
    },
    [requestViewChange, notes, guardedSetSelectedNoteId, guardedSetActiveView, undo],
  );

  // Global shortcuts: Ctrl/Cmd+K palette, Ctrl/Cmd+S save, Cmd+Z undo, Shift+Cmd+Z redo.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        immediateSave();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          void undo.redo();
        } else {
          void undo.undo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === "[") {
        e.preventDefault();
        const history = navigationHistoryRef.current;
        const target = history.entries[history.index - 1];
        if (target) {
          navigateTo({
            view: target.view,
            noteId: target.noteId ?? undefined,
            historyAction: "back",
          });
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === "]") {
        e.preventDefault();
        const history = navigationHistoryRef.current;
        const target = history.entries[history.index + 1];
        if (target) {
          navigateTo({
            view: target.view,
            noteId: target.noteId ?? undefined,
            historyAction: "forward",
          });
        }
      } else if (e.key === "F1") {
        e.preventDefault();
        requestViewChange("run");
      } else if (e.key === "F2") {
        e.preventDefault();
        requestViewChange("vault");
      } else if (e.key === "Escape") {
        if (presentationMode) {
          setPresentationMode(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [immediateSave, undo, requestViewChange, presentationMode, navigateTo]);

  const { renderMarkdown } = useMarkdownRender({
    notes,
    selectedNoteId,
    vaultPath,
    setSelectedNoteId: guardedSetSelectedNoteId,
    setIsEditingNote,
    saveNote,
  });

  const { ingestDialog, setIngestDialog, handleIngestSRD } = useIngest({
    showToast,
    loadRules,
    loadNotes,
    llmProvider,
    llmModel,
    llmApiKey,
    llmBaseUrl,
    onProgress: (progress) => {
      if (progress.phase === "pages") {
        showToast(`Reading pages… ${progress.processed}/${progress.total}`);
      } else {
        showToast(`AI formatting… batch ${progress.processed}/${progress.total}`);
      }
    },
  });

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    type: "note" | "folder" | "rule" | "rule-folder";
    targetId: string;
    path?: string;
    isRulebook?: boolean;
  } | null>(null);

  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  // Which folder's "+" add-asset dropdown is open (keyed by folder name).
  const [activeFolderDropdown, setActiveFolderDropdown] = useState<string | null>(null);

  const {
    pendingAssetTarget,
    assetFileInputRef,
    handleNewFolder,
    handleAssetFileSelected,
    handleTrashFolder,
    renderFolderDropdown,
  } = useFolderActions({
    setRules,
    setSelectedNoteId: guardedSetSelectedNoteId,
    setSelectedRuleId,
    setIsEditingNote,
    setIsEditingRule,
    setEditTitle,
    setEditContent,
    setEditFrontmatter,
    activeEditingNoteIdRef,
    setCurrentCanvasFolder,
    setActiveView: guardedSetActiveView,
    saveNote,
    handleNewNote,
    handleNewRule,
    trashFolder,
    deleteRulesFolder,
    currentNote,
    currentRule,
    notes,
    alert,
    showPrompt,
    confirm,
    pluginsList,
    contextMenu,
    activeFolderDropdown,
    setActiveFolderDropdown,
  });

  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(true);
  const [rightDrawerTab, setRightDrawerTab] = useState<RightDrawerTab>("scratchpad");

  const [showNewRuleModal, setShowNewRuleModal] = useState(false);
  const [showNewVaultModal, setShowNewVaultModal] = useState(false);

  const searchRef = useRef<HTMLDivElement | null>(null);
  useOnClickOutside(searchRef as any, () => setIsSearchOpen(false));

  const agent = useAgent(
    vaultPath,
    vaults,
    {
      llmProvider,
      llmModel,
      llmApiKey,
      llmBaseUrl,
      imageProvider,
      imageModel,
      imageApiKey,
      imageBaseUrl,
      ttsProvider,
      ttsApiKey,
      ttsBaseUrl,
    },
    selectedNoteId,
  );

  const refreshVaultData = useCallback(async () => {
    await loadNotes();
    await loadRules();
    await refreshVaultPath();
    await loadFolders();
    await loadTrashNotes();
    await loadSettings();
  }, [loadNotes, loadRules, refreshVaultPath, loadFolders, loadTrashNotes, loadSettings]);

  useEffect(() => {
    refreshVaultData();
    loadVaults();

    const unlisten = listen("vault-changed", () => {
      loadNotes()
        .then(() => loadFolders())
        .catch((err) => console.error("Background vault sync failed:", err));
    });

    return () => {
      unlisten.then((f) => f());
    };
  }, [refreshVaultData, loadVaults, loadNotes, loadFolders]);

  // Restore last view once per vault, only if the user has not already
  // navigated in this vault and no deep-link is queued. The restored view is
  // honoured exactly as saved, including non-vault views and note-less views.
  const restoreAttemptedForVaultRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!vaultPath) return;
    if (notes.length === 0) return;
    if (restoreAttemptedForVaultRef.current.has(vaultPath)) return;
    if (hasNavigatedForVaultRef.current.has(vaultPath)) return;
    if (pendingOpenRef.current) return;
    const last = loadLastView(vaultPath);
    if (!last) return;
    restoreAttemptedForVaultRef.current.add(vaultPath);
    navigateTo({ view: last.view, noteId: last.noteId ?? undefined, skipHistory: true });
  }, [vaultPath, notes, navigateTo]);


  const { initVaultChat } = agent;

  useEffect(() => {
    if (!vaultPath) return;
    initVaultChat();
  }, [vaultPath, initVaultChat]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [contextMenu]);

  const handleSaveSettingsCb = (data: any) => handleSaveSettings(data, alert);

  const handleSelectSearchResult = useCallback(
    (result: SearchResult) => {
      if (result.type === "note") {
        const matchedNote = notes.find((n) => n.path === result.path);
        if (matchedNote) {
          guardedSetSelectedNoteId(matchedNote.id);
          guardedSetActiveView("vault");
        }
      } else {
        const rule = rules.find((r) => r.id === result.path);
        if (rule) {
          setSelectedRuleId(rule.id);
          guardedSetActiveView("rules");
        }
      }
    },
    [notes, rules, guardedSetSelectedNoteId, guardedSetActiveView, setSelectedRuleId],
  );

  const backlinks = useMemo(() => {
    if (!selectedNoteId) return [];
    const currentNoteObj = notes.find((n) => n.id === selectedNoteId);
    if (!currentNoteObj) return [];

    // Resolve real wiki-links and single-bracket links against titles,
    // file stems, and aliases — see utils/links.ts.
    return findBacklinks(currentNoteObj, notes);
  }, [notes, selectedNoteId]);

  const sessionTools = useSessionTools({
    pluginsList,
    alert,
    vaultPath,
    imageProvider,
    imageModel,
    imageApiKey,
    imageBaseUrl,
    ttsProvider,
    ttsApiKey,
    ttsVoice,
    ttsBaseUrl,
    sttProvider,
    sttApiKey,
    sttBaseUrl,
  });

  const vaultActions = useVaultActions({
    notes,
    saveNote,
    loadNotes,
    trashNote,
    deleteRule,
    emptyTrash,
    deleteTrashedNote,
    normalizeCampaignMarkdown,
    setSelectedNoteId: guardedSetSelectedNoteId,
    setSelectedRuleId,
    setActiveView: guardedSetActiveView,
    setIsEditingNote,
    setCurrentCanvasFolder,
    confirm,
    alert,
    handleRollCharacterSheet,
    handleEvaluateEncounterThreat,
    handleInitiativeTracker,
    handleEncounterBuilder,
  });

  const handleExecuteIntent = useCallback(
    async (intent: Intent) => {
      switch (intent.kind) {
        case "roll":
          sessionTools.rollDiceNotation(intent.expression);
          break;
        case "find":
          setSearchQuery(intent.query);
          setIsSearchOpen(true);
          break;
        case "go":
          requestViewChange(intent.view as AppView);
          break;
        case "capture":
          try {
            await invoke("capture_note", {
              title: intent.text.slice(0, 60),
              content: intent.text,
              sourceType: null,
              sourceTitle: null,
              sourceAuthor: null,
              sourceUrl: null,
              target: null,
            });
            showToast("Captured.");
          } catch (err) {
            showToast("Capture failed: " + err);
          }
          break;
        case "ask":
          agent.setChatInput(intent.query);
          requestViewChange("ai");
          break;
      }
    },
    [sessionTools, setSearchQuery, setIsSearchOpen, requestViewChange, agent, showToast],
  );

  const captureInbox = useCaptureInbox({ alert, confirm });

  const handleMergeEntities = useCallback(
    (keepId: string, dropId: string) => {
      confirm(
        "Merge this duplicate entity? Links are rewritten to the kept note, and the dropped note is trashed (recoverable).",
        async () => {
          try {
            const msg = await invoke<string>("merge_entities", {
              keepId,
              dropId,
            });
            showToast(msg);
            await continuity.runAudit();
          } catch (err) {
            showToast("Merge failed: " + err);
          }
        },
      );
    },
    [confirm, showToast, continuity],
  );

  const handleCreateSnapshot = useCallback(
    async (label?: string) => {
      const info = await takeSnapshot(label);
      showToast(
        info
          ? `Snapshot taken — ${info.file_count} files, ${info.label || info.id}`
          : "Snapshot failed",
      );
      return info;
    },
    [takeSnapshot, showToast],
  );

  const handleRestoreFromSnapshot = useCallback(
    (id: string, path: string) => {
      confirm(
        `Restore "${path}" from this snapshot? The live copy is overwritten; files added since the snapshot are left alone.`,
        async () => {
          const ok = await restoreSnapshot(id, path);
          if (ok) {
            await loadNotes();
            showToast(`Restored ${path}`);
          } else {
            showToast("Restore failed — see the Time Machine panel");
          }
        },
      );
    },
    [confirm, restoreSnapshot, loadNotes, showToast],
  );

  /**
   * One-line summary of a bulk result. Partial success is normal, so the count
   * always appears and the first few failures are named rather than swallowed.
   */
  const describeBulk = useCallback((verb: string, result: BulkResult) => {
    const ok = result.succeeded.length;
    const failed = result.failed.length;
    if (failed === 0) return `${verb} ${ok} note${ok === 1 ? "" : "s"}`;
    const named = result.failed
      .slice(0, 3)
      .map((f) => f.path)
      .join(", ");
    const more = failed > 3 ? `, +${failed - 3} more` : "";
    return `${verb} ${ok}, ${failed} failed: ${named}${more}`;
  }, []);

  const handleBulkTrashNotes = useCallback(
    async (paths: string[]) => {
      confirm(
        `Move ${paths.length} note${paths.length === 1 ? "" : "s"} to the trash? They can be restored from Trash.`,
        async () => {
          try {
            const result = await invoke<BulkResult>("trash_notes", { paths });
            await loadNotes();
            await loadTrashNotes();
            showToast(describeBulk("Trashed", result));
          } catch (err) {
            showToast("Bulk trash failed: " + err);
          }
        },
      );
    },
    [confirm, loadNotes, loadTrashNotes, showToast, describeBulk],
  );

  const handleBulkMoveNotes = useCallback(
    async (paths: string[], targetFolder: string) => {
      try {
        const result = await invoke<BulkResult>("move_notes", {
          paths,
          targetFolder,
        });
        await loadNotes();
        await loadFolders();
        showToast(
          `${describeBulk("Moved", result)} → ${targetFolder || "Root"}`,
        );
      } catch (err) {
        showToast("Bulk move failed: " + err);
      }
    },
    [loadNotes, loadFolders, showToast, describeBulk],
  );

  const handleBulkTagNotes = useCallback(
    async (paths: string[], tag: string) => {
      try {
        const result = await invoke<BulkResult>("tag_notes", { paths, tag });
        await loadNotes();
        showToast(describeBulk(`Tagged with #${tag}:`, result));
      } catch (err) {
        showToast("Bulk tag failed: " + err);
      }
    },
    [loadNotes, showToast, describeBulk],
  );

  const handleRunSavedSearch = useCallback(
    (id: string) => {
      void savedSearches.run(id);
    },
    [savedSearches],
  );

  const handleDeleteSavedSearch = useCallback(
    (id: string) => {
      const name = savedSearches.searches.find((s) => s.id === id)?.name ?? "this smart folder";
      confirm(`Delete the smart folder "${name}"? The notes it matches are not touched.`, async () => {
        const ok = await savedSearches.remove(id);
        showToast(ok ? `Deleted "${name}"` : "Could not delete that smart folder");
      });
    },
    [confirm, savedSearches, showToast],
  );

  const handleSaveSavedSearch = useCallback(
    (name: string, query: string, kind: "filter" | "fts") => {
      void (async () => {
        const saved = await savedSearches.save({ name, kind, query });
        showToast(saved ? `Saved "${saved.name}"` : "Could not save that smart folder");
      })();
    },
    [savedSearches, showToast],
  );

  const handleDropNoteOnTimeline = useCallback(
    async (notePath: string) => {
      const date = await showPrompt(
        "Set this event's date (e.g. 1245-03-17):",
        "",
      );
      if (!date || !date.trim()) return;
      const note = notes.find((n) => n.path === notePath);
      if (!note) return;
      try {
        await saveNote({
          ...note,
          frontmatter: { ...note.frontmatter, date: date.trim() },
        });
        showToast("Event date set.");
      } catch (err) {
        showToast("Failed to set date: " + err);
      }
    },
    [showPrompt, notes, saveNote, showToast],
  );

  const handleToolbarClipUrl = useCallback(async () => {
    const url = await showPrompt("Enter a URL to clip:", "https://");
    if (!url || !url.trim()) return;
    try {
      const clip = await invoke<WebClip>("clip_webpage", { url: url.trim() });
      const title = clip.title || url.trim();
      confirm(`Save "${title}" as a note?`, () => {
        invoke<string>("capture_note", {
          title,
          content: clip.markdown,
          sourceType: "history",
          sourceTitle: clip.title,
          sourceAuthor: clip.site,
          sourceUrl: clip.url,
        })
          .then(() => alert("Note saved."))
          .catch((err) => alert("Failed to save note: " + err));
      });
    } catch (err) {
      alert("Failed to clip webpage: " + err);
    }
  }, [showPrompt, confirm, alert]);

  const loadWorlds = useCallback(async () => {
    try {
      const list = await invoke<WorldInfo[]>("list_worlds");
      setWorlds(list || []);
    } catch (err) {
      console.error("Failed to list worlds:", err);
    }
  }, []);

  const handleSwitchWorld = useCallback(
    async (path: string) => {
      try {
        await switchVault(path);
        await refreshVaultData();
        await loadWorlds();
      } catch (err) {
        alert("Failed to switch world: " + err);
      }
    },
    [switchVault, refreshVaultData, loadWorlds, alert],
  );

  const handleCreateWorld = useCallback(
    async (name: string, scaffoldFrom: string | null) => {
      try {
        const path = await invoke<string>("create_world", {
          name,
          scaffoldFrom,
        });
        await handleSwitchWorld(path);
      } catch (err) {
        alert("Failed to create world: " + err);
      }
    },
    [handleSwitchWorld, alert],
  );

  /**
   * Opens a cross-world search hit. Same world → select immediately; another
   * world → switch first, then open the note once the new vault's notes have
   * loaded (the switch is async and the note id only exists after indexing).
   */
  const handleSelectCrossWorldHit = useCallback(
    async (hit: CrossWorldHit) => {
      if (hit.world_path === vaultPath) {
        const note = notes.find((n) => n.path === hit.path);
        if (note) {
          guardedSetSelectedNoteId(note.id);
          guardedSetActiveView("vault");
        } else {
          showToast(`That note is no longer at ${hit.path}`);
        }
        return;
      }
      pendingOpenRef.current = hit.path;
      await handleSwitchWorld(hit.world_path);
      showToast(`Switched to ${hit.world}`);
    },
    [vaultPath, notes, handleSwitchWorld, showToast, guardedSetSelectedNoteId, guardedSetActiveView],
  );

  // Completes a cross-world open once the switched-to world's notes arrive.
  useEffect(() => {
    const target = pendingOpenRef.current;
    if (!target || notes.length === 0) return;
    const note = notes.find((n) => n.path === target);
    if (!note) return;
    pendingOpenRef.current = null;
    guardedSetSelectedNoteId(note.id);
    guardedSetActiveView("vault");
  }, [notes, guardedSetSelectedNoteId, guardedSetActiveView]);

  const handleExportWorld = useCallback(
    async (world: WorldInfo) => {
      try {
        const dest = await save({
          defaultPath: `${world.name}.zip`,
          filters: [{ name: "World bundle", extensions: ["zip"] }],
        });
        if (!dest || typeof dest !== "string") return;
        const result = await invoke<string>("export_world", {
          vaultPath: world.path,
          destPath: dest,
        });
        alert("Exported world to: " + result);
      } catch (err) {
        alert("Failed to export world: " + err);
      }
    },
    [alert],
  );

  const handleImportWorld = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "World bundle", extensions: ["zip"] }],
      });
      if (!selected || typeof selected !== "string") return;
      const path = await invoke<string>("import_world", {
        zipPath: selected,
      });
      await loadWorlds();
      await handleSwitchWorld(path);
    } catch (err) {
      alert("Failed to import world: " + err);
    }
  }, [loadWorlds, handleSwitchWorld, alert]);

  const [liminalOpen, setLiminalOpen] = useState(false);

  const handleOpenLiminal = useCallback(() => {
    setLiminalOpen(true);
  }, []);

  const handleCloseLiminal = useCallback(() => {
    setLiminalOpen(false);
  }, []);

  const handleMakeWorldFromLiminal = useCallback(
    async (name: string) => {
      try {
        const path = await invoke<string>("make_world_from_liminal", { name });
        await loadWorlds();
        await handleSwitchWorld(path);
      } catch (err) {
        alert("Failed to birth world from Liminal: " + err);
      }
    },
    [loadWorlds, handleSwitchWorld, alert],
  );

  useEffect(() => {
    loadWorlds();
  }, [loadWorlds]);

  return (
    <>
    <AppShell
      activeView={activeView}
      tabsSlot={
        <div className="document-tabs-bar" data-od-id="document-tabs-bar">
          <div className="document-tabs-history">
            <button
              type="button"
              className="document-tabs-history-btn"
              onClick={() => {
                const target = navigationHistory.entries[navigationHistory.index - 1];
                if (!target) return;
                navigateTo({
                  view: target.view,
                  noteId: target.noteId ?? undefined,
                  historyAction: "back",
                });
              }}
              disabled={!navigationHistory.canGoBack}
              title="Back"
              data-od-id="nav-history-back"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="document-tabs-history-btn"
              onClick={() => {
                const target = navigationHistory.entries[navigationHistory.index + 1];
                if (!target) return;
                navigateTo({
                  view: target.view,
                  noteId: target.noteId ?? undefined,
                  historyAction: "forward",
                });
              }}
              disabled={!navigationHistory.canGoForward}
              title="Forward"
              data-od-id="nav-history-forward"
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <DocumentTabs
            tabs={documentTabs.tabs}
            activeTabId={documentTabs.activeTabId}
            onSelect={(id) => {
              navigateTo({ view: "vault", noteId: id });
            }}
            onClose={(id) => {
              const wasActive = documentTabs.activeTabId === id;
              const nextId = documentTabs.closeTab(id);
              if (wasActive) {
                if (nextId) {
                  navigateTo({ view: "vault", noteId: nextId });
                } else {
                  navigateTo({ view: "vault" });
                }
              }
            }}
            onTogglePin={documentTabs.togglePin}
          />
        </div>
      }
      setActiveView={requestViewChange}
      theme={theme}
      setTheme={setTheme}
      vaultPath={vaultPath}
      worlds={worlds}
      onSwitchWorld={handleSwitchWorld}
      onOpenLiminal={handleOpenLiminal}
      onCreateWorld={handleCreateWorld}
      onExportWorld={handleExportWorld}
      onImportWorld={handleImportWorld}
      onMakeWorldFromLiminal={handleMakeWorldFromLiminal}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      isSearchOpen={isSearchOpen}
      setIsSearchOpen={setIsSearchOpen}
      searchResults={searchResults}
      searchExpanded={searchExpanded}
      notes={notes}
      rules={rules}
      onSelectSearchResult={handleSelectSearchResult}
      searchRef={searchRef}
      onLoadTrash={loadTrashNotes}
      onClipUrl={handleToolbarClipUrl}
      onOpenCommandPalette={() => setPaletteOpen(true)}
      activitySlot={
        <ActivityCentre
          entries={activity.entries}
          unread={activity.unread}
          open={activity.open}
          onToggle={activity.toggle}
          onClose={activity.close}
          onClear={activity.clear}
        />
      }
      statusStrip={
        <StatusStrip
          provider={llmProvider}
          model={llmModel}
          status={providerStatus}
          embeddingReady={embeddingReady}
          onOpenSettings={() => requestViewChange("settings")}
        />
      }
      hideChrome={presentationMode && activeView === "run"}
      rightPanel={
        !liminalOpen && activeView !== "settings" ? (
          <RightDrawer
            activeView={activeView}
            isOpen={isRightDrawerOpen}
            setIsOpen={setIsRightDrawerOpen}
            tab={rightDrawerTab}
            setTab={setRightDrawerTab}
            scratchpadText={sessionTools.scratchpadText}
            setScratchpadText={sessionTools.setScratchpadText}
            diceNotation={sessionTools.diceNotation}
            setDiceNotation={sessionTools.setDiceNotation}
            diceHistory={sessionTools.diceHistory}
            rollDiceNotation={sessionTools.rollDiceNotation}
            pluginsList={pluginsList}
            handleRollCharacterSheet={vaultActions.handleRollCharacterSheetCb}
            handleEvaluateEncounterThreat={vaultActions.handleEvaluateEncounterThreatCb}
            handleInitiativeTracker={vaultActions.handleInitiativeTrackerCb}
            handleEncounterBuilder={vaultActions.handleEncounterBuilderCb}
            scaffoldPlugin={scaffoldPlugin}
            showPrompt={showPrompt}
            alert={alert}
            currentChatMessages={agent.currentChatMessages}
            chatInput={agent.chatInput}
            setChatInput={agent.setChatInput}
            handleSendChatMessage={agent.handleSendChatMessage}
            handleStopAgentStream={agent.handleStopAgentStream}
            handleApproveAgentTool={agent.handleApproveAgentTool}
            handleRejectAgentTool={agent.handleRejectAgentTool}
            pendingApproval={agent.pendingApproval}
            isAgentStreaming={agent.isAgentStreaming}
            contextItems={agent.contextItems}
            addContextItem={agent.addContextItem}
            removeContextItem={agent.removeContextItem}
            notes={notes}
            selectedNoteId={selectedNoteId}
            rules={rules}
            renderMarkdown={renderMarkdown}
            vaultPath={vaultPath}
            resetCurrentVaultSession={agent.resetCurrentVaultSession}
            exportCurrentVaultSession={() => agent.exportCurrentVaultSession(getVaultLabel)}
            cloneCurrentVaultSession={agent.cloneCurrentVaultSession}
            sessionCloneTargetVaultPath={agent.sessionCloneTargetVaultPath}
            setSessionCloneTargetVaultPath={agent.setSessionCloneTargetVaultPath}
            vaults={vaults}
            memoryFacts={agent.memoryFacts}
            loadMemoryFacts={agent.loadMemoryFacts}
            addMemoryFact={agent.addMemoryFact}
            deleteMemoryFact={agent.deleteMemoryFact}
            isSummarizing={agent.isSummarizing}
            summaryText={agent.summaryText}
            handleSummarizeSession={agent.handleSummarizeSession}
            npcVoiceText={agent.npcVoiceText}
            setNpcVoiceText={agent.setNpcVoiceText}
            npcVoiceName={agent.npcVoiceName}
            setNpcVoiceName={agent.setNpcVoiceName}
            isSpeakingNpc={agent.isSpeakingNpc}
            npcAudioUrl={agent.npcAudioUrl}
            handleSpeakAsNpc={agent.handleSpeakAsNpc}
            isGeneratingChatImage={agent.isGeneratingChatImage}
            chatImageUrl={agent.chatImageUrl}
            handleGenerateChatImage={agent.handleGenerateChatImage}
            imagePrompt={sessionTools.imagePrompt}
            setImagePrompt={sessionTools.setImagePrompt}
            imageStyle={sessionTools.imageStyle}
            setImageStyle={sessionTools.setImageStyle}
            imageQuality={sessionTools.imageQuality}
            setImageQuality={sessionTools.setImageQuality}
            imageFixedSeed={sessionTools.imageFixedSeed}
            setImageFixedSeed={sessionTools.setImageFixedSeed}
            isGeneratingImage={sessionTools.isGeneratingImage}
            generatedImageUrl={sessionTools.generatedImageUrl}
            imageError={sessionTools.imageError}
            handleGenerateImage={sessionTools.handleGenerateImage}
            ttsText={sessionTools.ttsText}
            setTtsText={sessionTools.setTtsText}
            ttsProvider={ttsProvider}
            isGeneratingSpeech={sessionTools.isGeneratingSpeech}
            generatedSpeechUrl={sessionTools.generatedSpeechUrl}
            speechError={sessionTools.speechError}
            handleGenerateSpeech={sessionTools.handleGenerateSpeech}
            isTranscribing={sessionTools.isTranscribing}
            transcribedText={sessionTools.transcribedText}
            handleTranscribeAudio={sessionTools.handleTranscribeAudio}
            backlinks={backlinks}
            setSelectedNoteId={guardedSetSelectedNoteId}
            captureTitle={captureInbox.captureTitle}
            setCaptureTitle={captureInbox.setCaptureTitle}
            captureContent={captureInbox.captureContent}
            setCaptureContent={captureInbox.setCaptureContent}
            captureUrl={captureInbox.captureUrl}
            setCaptureUrl={captureInbox.setCaptureUrl}
            captureSourceType={captureInbox.captureSourceType}
            setCaptureSourceType={captureInbox.setCaptureSourceType}
            isClipping={captureInbox.isClipping}
            clipResult={captureInbox.clipResult}
            handleClipUrl={captureInbox.handleClipUrl}
            handleSaveClipAsNote={captureInbox.handleSaveClipAsNote}
            handleSaveCapture={captureInbox.handleSaveCapture}
            handleFileDrop={captureInbox.handleFileDrop}
            provenanceTaxonomy={provenanceTaxonomy}
          />
        ) : (
          <SettingsRightPanel tab={settingsTab} setTab={setSettingsTab} />
        )
      }
    >
      {liminalOpen && (
        <LiminalView
          worlds={worlds}
          onMakeWorldFromLiminal={handleMakeWorldFromLiminal}
          onClose={handleCloseLiminal}
        />
      )}

      {!liminalOpen && activeView === "dashboard" && (
        <DashboardView
          notes={notes}
          rules={rules}
          setActiveView={guardedSetActiveView}
          setSelectedNoteId={guardedSetSelectedNoteId}
        />
      )}

      {!liminalOpen && (activeView === "vault" || activeView === "canvas") && (
        <CampaignVaultView
          activeView={activeView}
          notesByFolder={notesByFolder}
          collapsedFolders={collapsedFolders}
          setCollapsedFolders={setCollapsedFolders}
          selectedNoteId={selectedNoteId}
          setSelectedNoteId={guardedSetSelectedNoteId}
          currentNote={currentNote}
          isEditingNote={isEditingNote}
          setIsEditingNote={setIsEditingNote}
          editTitle={editTitle}
          setEditTitle={setEditTitle}
          editFrontmatter={editFrontmatter}
          setEditFrontmatter={setEditFrontmatter}
          editContent={editContent}
          setEditContent={setEditContent}
          setContextMenu={setContextMenu}
          activeFolderDropdown={activeFolderDropdown}
          setActiveFolderDropdown={setActiveFolderDropdown}
          renderFolderDropdown={renderFolderDropdown}
          handleNewNote={(folder) => handleNewNote(folder)}
          onBulkTrashNotes={handleBulkTrashNotes}
          onBulkMoveNotes={handleBulkMoveNotes}
          onBulkTagNotes={handleBulkTagNotes}
          savedSearches={savedSearches.searches}
          activeSavedSearchId={savedSearches.activeId}
          savedSearchMatchCount={savedSearches.results?.length ?? null}
          onRunSavedSearch={handleRunSavedSearch}
          onClearSavedSearch={savedSearches.clear}
          onDeleteSavedSearch={handleDeleteSavedSearch}
          onSaveSavedSearch={handleSaveSavedSearch}
          handleNewFolder={(parentFolder) => handleNewFolder(parentFolder)}
          handleTrashNote={vaultActions.handleTrashNote}
          renderMarkdown={renderMarkdown}
          currentCanvasFolder={currentCanvasFolder}
          setCurrentCanvasFolder={setCurrentCanvasFolder}
          handleNormalizeVaultMarkdown={vaultActions.handleNormalizeVaultMarkdown}
          triggerImmediateSave={immediateSave}
          notes={vaultNotes}
          setActiveView={guardedSetActiveView}
          onSelectNoteFromCanvas={vaultActions.handleSelectNoteFromCanvas}
          onSelectCanvas={vaultActions.handleSelectCanvas}
          provenanceTaxonomy={provenanceTaxonomy}
          handleGenerateImageFromNote={sessionTools.handleGenerateImageFromNote}
          isGeneratingImage={sessionTools.isGeneratingImage}
          discoveredFolders={discoveredFolders}
          onRenameNote={renameNote}
          onRenameFolder={renameFolder}
          onMoveNote={moveNote}
          onMoveFolder={moveFolder}
          onDuplicateNote={duplicateNote}
          onArchiveNote={archiveNote}
          onArchiveFolder={archiveFolder}
          onChangeNoteIcon={changeNoteIcon}
          onRevealInFileManager={revealInFileManager}
          onImportFiles={importFiles}
        />
      )}

      {!liminalOpen && activeView === "rules" && (
        <RulesView
          rulesByFolder={rulesByFolder}
          collapsedFolders={collapsedFolders}
          setCollapsedFolders={setCollapsedFolders}
          setContextMenu={setContextMenu}
          activeFolderDropdown={null}
          setActiveFolderDropdown={() => {}}
          renderFolderDropdown={renderFolderDropdown}
          selectedRuleId={selectedRuleId}
          setSelectedRuleId={setSelectedRuleId}
          isEditingRule={isEditingRule}
          setIsEditingRule={setIsEditingRule}
          handleNewRule={() => setShowNewRuleModal(true)}
          handleNewRuleFolder={handleNewRuleFolder}
          handleInsertRuleImage={handleInsertRuleImage}
          handleDeleteRule={vaultActions.handleDeleteRule}
          editRuleTitle={editRuleTitle}
          setEditRuleTitle={setEditRuleTitle}
          editRulePath={editRulePath}
          setEditRulePath={setEditRulePath}
          editRuleCategory={editRuleCategory}
          setEditRuleCategory={setEditRuleCategory}
          editRuleSource={editRuleSource}
          setEditRuleSource={setEditRuleSource}
          editRuleContent={editRuleContent}
          setEditRuleContent={setEditRuleContent}
          currentRule={currentRule}
          renderMarkdown={renderMarkdown}
        />
      )}

      {!liminalOpen && activeView === "ai" && (
        <AiView
          currentChatMessages={agent.currentChatMessages}
          chatInput={agent.chatInput}
          setChatInput={agent.setChatInput}
          handleSendChatMessage={agent.handleSendChatMessage}
          handleStopAgentStream={agent.handleStopAgentStream}
          handleApproveAgentTool={agent.handleApproveAgentTool}
          handleRejectAgentTool={agent.handleRejectAgentTool}
          pendingApproval={agent.pendingApproval}
          isAgentStreaming={agent.isAgentStreaming}
          contextItems={agent.contextItems}
          addContextItem={agent.addContextItem}
          removeContextItem={agent.removeContextItem}
          notes={notes}
          rules={rules}
          renderMarkdown={renderMarkdown}
          sessionTemperature={agent.sessionTemperature}
          setSessionTemperature={agent.setSessionTemperature}
          defaultTemperature={llmTemperature}
          onMakeWorldDefault={(value) =>
            invoke<{
              name: string | null;
              campaign_system: string | null;
              description: string | null;
              tag_colors: Record<string, string> | null;
              image_style_template: string | null;
              firm_wild: number | null;
            }>("load_vault_settings")
              .then((settings) =>
                invoke("save_vault_settings", {
                  settings: { ...settings, firm_wild: value },
                }),
              )
              .then(() => undefined)
          }
        />
      )}

      {!liminalOpen && activeView === "trash" && (
        <TrashView
          trashedNotes={trashedNotes}
          handleEmptyTrash={vaultActions.handleEmptyTrash}
          handleRestoreNote={restoreNote}
          handleDeleteTrashedNote={vaultActions.handleDeleteTrashedNote}
        />
      )}

      {!liminalOpen && activeView === "character-sheets" && (
        <CharacterSheetView
          vaultPath={vaultPath}
          onOpenNote={(noteId) => {
            guardedSetSelectedNoteId(noteId);
            guardedSetActiveView("vault");
          }}
        />
      )}

      {!liminalOpen && activeView === "map" && (
        <MapBuilderView
          vaultPath={vaultPath}
          mapRelPath="Maps/Active_Map.canvas"
          onDirtyChange={setMapDirty}
          registerSave={setMapSave}
        />
      )}

      {!liminalOpen && activeView === "graph" && (
        <EntityGraphView
          notes={notes}
          noteTypes={noteTypes}
          provenanceTaxonomy={provenanceTaxonomy}
          onOpenNote={(noteId) => {
            guardedSetSelectedNoteId(noteId);
            guardedSetActiveView("vault");
          }}
        />
      )}

      {!liminalOpen && activeView === "timeline" && (
        <TimelineView
          notes={notes}
          onDropNote={handleDropNoteOnTimeline}
          onOpenNote={(noteId) => {
            guardedSetSelectedNoteId(noteId);
            guardedSetActiveView("vault");
          }}
        />
      )}

      {!liminalOpen && activeView === "continuity" && (
        <ContinuityView
          report={continuity.report}
          loading={continuity.loading}
          onRunAudit={continuity.runAudit}
          onOpenNote={(noteId) => {
            guardedSetSelectedNoteId(noteId);
            guardedSetActiveView("vault");
          }}
          onMerge={handleMergeEntities}
        />
      )}

      {!liminalOpen && activeView === "time-machine" && (
        <TimeMachineView
          snapshots={snapshots.snapshots}
          loading={snapshots.loading}
          error={snapshots.error}
          selectedId={snapshots.selectedId}
          changes={snapshots.changes}
          diffLoading={snapshots.diffLoading}
          onRefresh={snapshots.refresh}
          onCreate={handleCreateSnapshot}
          onSelect={snapshots.diff}
          onRestore={handleRestoreFromSnapshot}
        />
      )}

      {!liminalOpen && activeView === "run" && (
        <RunModeView
          sceneNote={
            (() => {
              const n = notes.find(
                (x) => x.id === runMode.runState.scene_note_id,
              );
              return n
                ? { id: n.id, title: n.title, content: n.content }
                : null;
            })()
          }
          pinnedRules={rules
            .filter((r) =>
              (runMode.runState.pinned_rule_ids ?? []).includes(r.id),
            )
            .map((r) => ({ id: r.id, title: r.title, content: r.content }))}
          availableNotes={notes.map((n) => ({ id: n.id, title: n.title }))}
          availableRules={rules.map((r) => ({ id: r.id, title: r.title }))}
          pinnedRuleIds={runMode.runState.pinned_rule_ids ?? []}
          onSelectScene={(id) => runMode.setScene(id || null)}
          onTogglePinRule={(id) => {
            const ids = runMode.runState.pinned_rule_ids ?? [];
            runMode.setPinnedRules(
              ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
            );
          }}
          diceHistory={sessionTools.diceHistory}
          rollDice={sessionTools.rollDiceNotation}
          initiativeState={initiative.state}
          ledgerEvents={ledger.events}
          presentation={presentationMode}
          onTogglePresentation={() => setPresentationMode((p) => !p)}
          onEndSession={() => {
            void handleCreateSnapshot(
              `Session — ${new Date().toLocaleDateString()}`,
            );
            requestViewChange("dashboard");
          }}
        />
      )}

      {!liminalOpen && activeView === "settings" && (
        <SettingsView
          register={register}
          handleSubmit={handleSubmit}
          onSubmit={handleSaveSettingsCb}
          errors={errors}
          isDirty={isDirty}
          isValid={isValid}
          watch={watch}
          setValue={setValue}
          vaultPath={vaultPath}
          pluginsList={pluginsList}
        />
      )}

      <ContextMenu
        menu={contextMenu}
        onNoteTrash={vaultActions.handleTrashNote}
        onFolderTrash={handleTrashFolder}
        onRuleDelete={vaultActions.handleDeleteRule}
        onClose={() => setContextMenu(null)}
      />

      <NewRuleModal
        open={showNewRuleModal}
        onClose={() => setShowNewRuleModal(false)}
        onSave={(folder, title) => {
          if (title.trim()) {
            const newId = `rule-${Date.now()}`;
            const newRule: RuleEntry = {
              id: newId,
              title: title.trim(),
              path: `${folder}/${title.trim()}.md`,
              category: folder.split("/")[0] || "General",
              source: "Homebrew",
              content: `# ${title.trim()}\n\nWrite your rule details and mechanics here...`,
            };
            setRules((prev: RuleEntry[]) => [...prev, newRule]);
            setSelectedRuleId(newId);
            setIsEditingRule(true);
            guardedSetActiveView("rules");
          }
          setShowNewRuleModal(false);
        }}
      />

      <NewVaultModal
        open={showNewVaultModal}
        onClose={() => setShowNewVaultModal(false)}
        currentCanvasFolder={currentCanvasFolder}
      />

      <ConfirmModal
        open={confirmDialog.open}
        message={confirmDialog.message}
        onCancel={() => setConfirmDialog({ open: false, message: "" })}
        onConfirm={() => {
          pendingConfirm?.();
          setPendingConfirm(null);
          setConfirmDialog({ open: false, message: "" });
        }}
      />

      <PromptModal
        open={promptDialog.open}
        message={promptDialog.message}
        defaultValue={promptDialog.defaultValue}
        onCancel={() => {
          promptDialog.resolve(null);
          setPromptDialog({ open: false, message: "", defaultValue: "", resolve: () => {} });
        }}
        onSubmit={(value) => {
          promptDialog.resolve(value);
          setPromptDialog({ open: false, message: "", defaultValue: "", resolve: () => {} });
        }}
      />

      <AlertModal
        open={alertDialog.open}
        message={alertDialog.message}
        onClose={() => setAlertDialog({ open: false, message: "" })}
      />

      {showMapGuard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-guard-title"
          tabIndex={-1}
          style={{
            position: "fixed",
            inset: 0,
            background: "var(--overlay)",
            zIndex: 10000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          onClick={handleMapGuardCancel}
        >
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 0,
              padding: "20px",
              maxWidth: "360px",
              width: "90%",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div id="map-guard-title" style={{ fontSize: "14px", lineHeight: 1.5 }}>
              You have unsaved map changes. Save before leaving?
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                type="button"
                onClick={handleMapGuardCancel}
                style={{
                  background: "transparent",
                  border: "1px solid var(--border)",
                  color: "var(--fg)",
                  padding: "6px 12px",
                  borderRadius: 0,
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleMapGuardDiscard}
                style={{
                  background: "transparent",
                  border: "1px solid var(--border)",
                  color: "var(--fg)",
                  padding: "6px 12px",
                  borderRadius: 0,
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleMapGuardSave}
                style={{
                  background: "var(--accent)",
                  border: "none",
                  color: "var(--on-accent)",
                  padding: "6px 12px",
                  borderRadius: 0,
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <IngestModal
        open={ingestDialog.open}
        fileName={ingestDialog.fileName}
        onSelect={(mode, autoChunk) => {
          ingestDialog.onSelect?.(mode, autoChunk);
          setIngestDialog({ open: false, fileName: "", onSelect: null });
        }}
        onCancel={() =>
          setIngestDialog({ open: false, fileName: "", onSelect: null })
        }
      />

      <input
        type="file"
        id="srd-file-input"
        style={{ display: "none" }}
        accept=".md,.txt,.pdf"
        onChange={handleIngestSRD}
      />
      <input
        type="file"
        ref={assetFileInputRef}
        style={{ display: "none" }}
        accept={
          pendingAssetTarget?.type === "image"
            ? "image/*"
            : pendingAssetTarget?.type === "audio"
              ? "audio/*"
              : "*/*"
        }
        onChange={handleAssetFileSelected}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        views={PALETTE_VIEWS}
        notes={notes.map((n) => ({ id: n.id, title: n.title, path: n.path }))}
        recentNoteIds={recentNoteIds}
        onSelect={handlePaletteSelect}
        onIntent={handleExecuteIntent}
        undoLabel={undo.canUndo ? undo.undoLabel : undefined}
        redoLabel={undo.canRedo ? undo.redoLabel : undefined}
        crossWorldScope={crossWorldScope}
        onToggleCrossWorldScope={() => {
          setCrossWorldScope((scope) => {
            if (scope) crossWorld.clear();
            return !scope;
          });
        }}
        onCrossWorldSearch={crossWorld.search}
        crossWorldHits={crossWorld.hits}
        crossWorldLoading={crossWorld.loading}
        crossWorldSemanticUsed={crossWorld.semanticUsed}
        crossWorldWorldsScanned={crossWorld.worldsScanned}
        onSelectCrossWorld={handleSelectCrossWorldHit}
      />
      {toast && <Toast message={toast} onDismiss={dismissToast} />}
    </AppShell>
    </>
  );
}

export default App;
