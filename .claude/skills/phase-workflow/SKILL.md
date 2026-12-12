---

name: phase-workflow
description: Run one Pocketloom roadmap phase (a session in docs/PHASES.md) the safe way: read its brief, write a plan, stop for the user's approval, then orchestrate the build, verify, commit and update the tracker. Use when the user says "start phase", "next phase", names a session id like S2.3, or asks to plan then build a roadmap item.
---

# Phase workflow: plan, approve, build

One phase per session. The brief for each phase is in `docs/PHASES.md`. The architecture rules and local gotchas are in `CLAUDE.md`.

Argument: a session id such as `S2.3`. With no argument, take the first row in the `docs/PHASES.md` status table whose state is "Not started" and whose dependencies are done, and say which one you picked.

## 1. Orient (read-only, no edits)

1. Read the brief for the id, the status table, and the handoff notes at the end of `docs/PHASES.md`.
2. If the brief's dependencies are not done, stop and say so.
3. If this session has already worked on a different phase, say so and ask the user to open a fresh session: one phase per session.
4. Read only the code the brief points at. Use the `Explore` agent for broad searches so the main context stays small.
5. Check the working tree is clean (`git status`). If not, report what is uncommitted and ask what to do.
6. Be on `dev`: `git switch dev` (or `git switch -c dev` from `main` if it does not exist), then `git fetch origin && git merge --ff-only origin/main` so `dev` starts from what is already merged. Never commit on `main`; a hook blocks it.

## 2. Plan (still no code)

Write the plan in the reply, not in a file, in this shape:

- **Goal** in one sentence.
- **Slices**, in build order. For each: what changes, in which packages, and how it will be tested.
- **Layer checklist**: ppm schema, commands, flow-lint, expression, simulator, web editor, renderer, codegen, companion, server, docs/ADR. Mark each as touched or not, with a reason.
- **Decisions needed from the user**: every choice the brief marks "Decide", each with a recommended default.
- **Approvals needed**: any new third-party dependency, new server endpoint or migration, new secret or environment variable, change to a protected file, anything outward-facing.
- **Verification**: which gates, which device runs, which Playwright specs.
- **Parallelism**: which slices are independent enough for subagents and which must be done by you in order.
- **Risks and what I will not do** (scope kept out on purpose).

## 3. Stop for approval

End the plan with a question in its own paragraph that names what the user is approving, and wait. Use `AskUserQuestion` when there are real choices to make. Do not start the build, create files, install packages or start servers before an explicit yes. A partial yes ("go, but skip X") changes the plan: restate the change in one line, then proceed.

## 4. Orchestrate (after approval)

- Build slice by slice, each ending green (`pnpm exec turbo run typecheck test` for the touched packages) before the next starts.
- Order inside a slice: schema, commands, lint, simulator, then web, codegen and companion. The model layer must be settled first because everything else reads it.
- Delegate only independent work: for example the web editor and the companion can proceed in parallel once the schema and simulator are done. Give each subagent a written brief with the files, the contract (types, command names) and the check to run, and review its diff yourself. Do not delegate work that touches the same files.
- Use the specialist agents: `code-reviewer` on the finished diff, `design-qa` after UI changes, `device-tester` for the device runs, `verifier` for the gate. Give reviewers the diff, not your conclusions.
- Consult the Android and iOS skills named in `CLAUDE.md` before changing what the generator emits.
- Prove generated code compiles: `SAMPLE_<FIXTURE>=1 pnpm sample <dir>` into a scratch directory, then Gradle for Android and `:shared:compileKotlinIosSimulatorArm64`. Check the fixture really contains the new feature before trusting the build.
- Run on the Android emulator you started and check behaviour, not just that it launches. Never touch `emulator-5554`.
- If something in the plan turns out wrong, stop and tell the user rather than quietly changing scope.

## 5. Close out

1. `/verify` (biome, `pnpm boundaries`, typecheck and tests, tooling tests, Playwright, companion Gradle checks). Fix failures; never weaken a test.
2. Write the ADR (next number in `docs/adr/`, indexed in `docs/architecture.md`), update the `docs/DESIGN.md` tracker, tick the row in `docs/PHASES.md` and append a handoff note (decisions made, known gaps, anything the next session must know).
3. Commit on `dev` with a conventional message and the attribution trailers. Never `--no-verify`. Commit at the end of each slice or sub-phase as well, so the history reads as steps. Do not push (it is denied here): tell the user to run `git push origin dev` (or `/ship`). GitHub then opens the pull request into `main` and merges it once the required checks pass; see "Shipping" in `docs/PHASES.md`.
4. Report: what works (and how you saw it), what you did not verify, known gaps, processes you started and could not stop, and the next session id. Tell the user to start that one in a new session, after the previous pull request has merged (check with `gh pr list --state merged --head dev --limit 1`).
