# Fix all ship-blocking review findings (R1-R7) for per-note revision history, keep all four gates green, and commit.

Started: 2026-12-05T19:17:24.948Z

## Phases

- [x] 2. 4. 3. 2. 1. Fix R1: payload key mismatch for get/restore note revision + test
- [ ] 2. Fix R2: preserve revision history across rename/move/trash/restore; current-path resolution
- [ ] 3. Fix R3: record revisions on missed write paths; pre-restore snapshot; frontend apply restored note
- [ ] 4. Fix R4: deterministic frontmatter hashing to avoid duplicate watcher revisions
- [ ] 5. Fix R5/R6/R7 cheap items: reset state, date fix, note_id capture, metadata-only listing + tests
- [ ] 6. Run all four gates
- [ ] 7. Commit fix

Tick a phase only when its evidence exists. `pwf_check` refuses completion while any box is empty.
