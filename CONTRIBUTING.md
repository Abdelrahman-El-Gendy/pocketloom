# Contributing

- Conventional Commits (`feat(ppm): ...`); a `commit-msg` hook enforces it. Keep PRs small.
- Add a changeset (`pnpm changeset`) for package changes.
- Pre-commit runs Biome and typecheck; pre-push runs the tests. Do not skip them; fix the cause.
- No `any` (lint-enforced). Pure packages must not import React; see `pnpm boundaries`.
- Every edit goes through a command; never mutate the document directly.
- Golden snapshots (`__snapshots__`) change only when generated output intentionally changes; review the diff.
- Never commit secrets. Use `.env.example` and validated env parsing.
