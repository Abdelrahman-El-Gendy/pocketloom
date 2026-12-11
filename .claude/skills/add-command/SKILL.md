---

name: add-command
description: Add a new invertible document command to Pocketloom (packages/ppm-commands) with tests. Use whenever the editor needs a new way to change the project document.
---

# Add a command

All edits go through `packages/ppm-commands/src/commands.ts`.

1. Add a variant to the `Command` union. Do not reuse the `type` key for payload fields (use e.g. `varType`).
2. Handle it in `mutate()`: clone-and-modify, validate inputs, throw `CommandError` with a clear message. The inverse is automatic (a `restore` snapshot), so there is no inverse code to write.
3. If it changes the schema shape, update `packages/ppm/src/schema.ts` and add a forward migration in `migrate.ts`. Prefer flat string keys in `theme.tokens` over a schema bump.
4. Tests in `commands.test.ts`: success path, undo returns the exact original document, each rejection path, and that the JSON patch only touches the expected path. The fast-check property test must still pass.
5. Add a store action in `apps/web/src/store.ts` if the UI needs a convenience wrapper. The UI calls `run(command)` and never mutates `doc`.
6. Add or extend `flow-lint` rules if the command can create a state the generator cannot handle.
7. Run `/verify`.
