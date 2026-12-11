# 0003. Invertible commands for every edit

Status: Accepted (Phase 0)

**Decision.** All edits are `Command` values applied by `apply(doc, cmd)`, returning `{doc, inverse, patch}`. The inverse of every command is an exact `restore` snapshot of the previous document, so undo is lossless by construction. `diffPatch` produces a JSON Patch (add/remove/replace) used for autosave and the preview relay.

**Consequences.** Undo/redo, autosave and version history hang off one pipeline. Snapshots cost memory for very large documents; revisit with structural sharing (Immer) if the Phase-1 benchmark demands it. Property tests assert undo-all restores the original and redo-all matches the forward result.
