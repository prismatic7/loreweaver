# Progress — Fix all ship-blocking review findings (R1-R7) for per-note revision history, keep all four gates green, and commit.

## 2026-12-05 19:17
Plan created with 7 phase(s).

## 2026-12-05 19:19 — phase 1 complete
R1 fixed: renamed Rust params to `id`, frontend passes `{ revisionId }`, test updated to assert exact payload `{ revisionId: "rev-1" }`.

## 2026-12-05 19:25 — phase 2 complete
R2 schema + persistence changes: ON DELETE RESTRICT on note_revisions, soft_delete_note_by_path, permanently_delete_note, update_note_path helpers; wired into trash_note, trash_folder, rename_note, rename_folder, empty_trash, delete_trashed_note.

## 2026-12-05 19:31 — phase 3 complete
R3 record revisions on missed write paths and pre-restore snapshot: added revision on tag_note_impl and resolve_wiki_link; restore_note_revision now records a post-restore revision after the restore; restore_note_from_snapshot now returns a CampaignNote. Snapshot restore deliberately creates a new note id lineage.

## 2026-12-05 19:31 — phase 4 complete
R4 deterministic frontmatter hashing: added deterministic_frontmatter_json that sorts frontmatter keys before JSON serialization in record_revision.

## 2026-12-05 20:34 — phase 2 complete
R2 fixed: ON DELETE RESTRICT, soft_delete_note_by_path, permanently_delete_note, update_note_path helpers wired into trash/rename/empty/delete paths.
