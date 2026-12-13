# Pocketloom phases: one session each

Source of truth for _what_ each phase is: `docs/DESIGN.md` §13. This file turns the remaining roadmap into **session briefs**. Each brief is small enough to finish in one fresh Claude Code session.

**How to use it.** Type `/phase-workflow S2.3` (or the id you want). The session reads only its own brief, plans, waits for your approval, then builds. When it finishes it ticks the row below and commits.

## Rules every session follows

- Plan first. Do not write code until the plan is approved (the `phase-workflow` skill enforces this).
- Every slice goes through all layers that apply: model (`ppm`), commands, flow-lint, simulator, web editor, generated Compose, companion preview, docs and an ADR.
- Ask before adding a third-party dependency; record it in an ADR.
- Verify for real: the full gate (`/verify`), plus the generated app on the Android emulator, plus an iOS compile.
- Local environment rules live in `CLAUDE.md` (port 8081, emulator-5554, no kill, no push).

## Shipping: dev to main

Every feature, phase or sub-phase ends the same way:

1. **Commit on `dev`** (conventional message). A hook blocks commits on `main`.
2. **Push `dev`**: `git push origin dev` (or `/ship`). Claude cannot push here, so this step is yours. The local pre-push hook runs the unit tests first.
3. **GitHub opens the PR** from `dev` into `main` (`.github/workflows/promote.yml`) and asks for auto-merge.
4. **CI runs** on that commit (`.github/workflows/ci.yml`: checks, e2e, companion, generated Android and iOS builds).
5. **GitHub merges** the PR into `main` once every required check passes. If a check fails, nothing merges: fix it on `dev`, commit, push again; the same PR updates.
6. **Sync**: before the next piece of work, `git switch dev && git fetch origin && git merge --ff-only origin/main`.

Repo settings this relies on (public repo, so they are available for free): auto-merge allowed; `main` protected so that a pull request and the checks `checks`, `e2e (1)`, `e2e (2)`, `companion`, `generated-sample`, `generated-ios` must pass (admins can still bypass in an emergency); GitHub Actions allowed to create pull requests.

## Status

| Id    | Session                                          | Depends on | State           |
| ----- | ------------------------------------------------ | ---------- | --------------- |
| S2.1  | Drawer navigator                                 | n/a        | Done (ADR 0017) |
| S2.2  | Modal screens                                    | n/a        | Done (ADR 0018) |
| S2.3  | Guards                                           | S2.2       | Done (ADR 0019) |
| S2.4  | Deep links                                       | S2.3       | Done (ADR 0021) |
| S2.5  | REST data sources                                | n/a        | Done (ADR 0022) |
| S2.6  | Forms and validation                             | S2.5       | Done (ADR 0023) |
| S2.7  | Capability actions and the device panel          | n/a        | Not started     |
| S2.8  | Capability modules: identity and storage         | S2.7       | Not started     |
| S2.9  | Capability modules: sensors and media            | S2.7       | Not started     |
| S2.10 | Reusable components                              | n/a        | Not started     |
| S2.11 | Template gallery                                 | S2.10      | Not started     |
| S2.12 | GitHub export with PR flow                       | n/a        | Not started     |
| S2.13 | Accessibility overlay and responsive stress test | n/a        | Not started     |
| S3.1  | React Native (Expo) target                       | Phase 2    | Not started     |
| S3.2  | Real-time collaboration, comments, roles         | Phase 2    | Not started     |
| S3.3  | Cloud builds and store handoff                   | S2.12      | Not started     |
| S3.4  | Component SDK and Figma import                   | S2.10      | Not started     |
| S3.5  | Tablet, foldable layouts and localization        | Phase 2    | Not started     |

Phase 0 (foundations) and Phase 1 (MVP) are done; their trackers are in `docs/DESIGN.md`.

---

## Phase 2: Beta

### S2.3 Guards

**Goal.** A screen can require a condition; if it is false, navigation is redirected instead.
**Scope.** `screen.guard { when: expression, redirectTo: screenId }`. The expression uses `$state` (for example `=$state.signedIn`). Applies to every way of arriving: navigate, tab or menu select, deep link later.
**Layers.** `ppm` schema + commands (`setGuard`, refuse a redirect to itself or a loop), flow-lint (`guard-loop`, `guard-missing-redirect`, guard on start screen), simulator (evaluate on every navigation, log the redirect), Flow panel UI, generated Compose (check in `Navigator.navigate` and `selectTab`), companion `Runtime`.
**Exit.** Playwright: a guarded screen redirects until a state flag is set; generated app on the emulator does the same.
**Decide with the user.** Redirect only, or also a "deny with message"? Default: redirect only.

### S2.4 Deep links

**Goal.** A URL opens a specific screen with parameters.
**Scope.** `navigation.links { scheme, hosts }`; each screen route doubles as the link path (`/workout/:id`). Simulator "Open link" box. Guards apply to links (arrive, redirect).
**Layers.** schema + commands, flow-lint (unknown host, duplicate paths), simulator, web UI (Links panel), codegen: `AndroidManifest` intent filters, `Info.plist` `CFBundleURLTypes`, associated-domains placeholder, a `handleLink(url)` in `Navigator`; companion preview ignores links.
**Exit.** `adb shell am start -d scheme://host/path` opens the right screen in the generated app; iOS compile; Playwright for the Links panel.
**Decide.** Custom scheme only now, or also https App Links and Universal Links (needs a hosted association file; default: scheme now, https config emitted as a documented TODO).

### S2.5 REST data sources

**Goal.** A list or text can be bound to data fetched from an HTTP API instead of mock rows.
**Scope.** `dataSources[]` `{ name, baseUrl, path, method, headers (no secrets), response shape }`; a `fetch` action with `onSuccess/onError`; loading/error/empty states on `List`. Simulator uses sample responses (no real network in the editor).
**Layers.** schema, commands, flow-lint, expression (`$data.name`), simulator, Data tab, codegen (HTTP client, repository, `UiState`), companion.
**Needs approval.** A Kotlin HTTP client dependency in generated apps (Ktor is the usual choice). Record in an ADR. Secrets: never emitted; API keys become build config placeholders.
**Exit.** Generated app fetches a public JSON API on the emulator and renders the list.

### S2.6 Forms and validation

**Goal.** A `Form` of inputs with validators and a submit action.
**Scope.** Validators (required, min/max length, pattern, email, number range), per-field error text, submit disabled until valid, submit can call a REST data source (S2.5).
**Layers.** schema (validators on `TextField`), expression for cross-field rules, simulator (live errors), inspector UI, codegen (field state, error rendering), companion, flow-lint (form with no submit).
**Exit.** A signup form blocks submit until valid in the simulator and in the generated app.

### S2.7 Capability actions and the device panel

**Goal.** The device panel settings from Phase 1 start to matter.
**Scope.** Actions `location.current → $coords`, `camera.capture → $photo`, `network.state → $online`; the simulator returns the panel's fake location, camera choice and offline flag; permission prompts already exist.
**Layers.** action schema + commands, simulator, Capabilities panel config, codegen wrappers (reusing the existing permission wizard output), companion, flow-lint (capability used but not enabled).
**Exit.** Toggling "offline" in the simulator changes what a bound text shows; generated app compiles with the wrappers.
**Skills to consult.** `android-permissions-security`, `camerax`, `permissionkit`, `vision-framework`.

### S2.8 Capability modules: identity and storage

Biometrics (success/fail toggle in the panel), local notifications, contacts and calendar (read/write scope), file storage (key-value, secure). Each is one module: config UI, simulator stub, generated wrapper, manifest and `Info.plist` entries, Permissions Report row. Push notifications stay separate (Firebase/APNs setup is its own piece of work; propose it as S2.8b if wanted).

### S2.9 Capability modules: sensors and media

Photo library, microphone, sensors (accelerometer, gyro, step count), haptics, share sheet, clipboard. Same module shape as S2.8.

### S2.10 Reusable components

**Goal.** Select a subtree, turn it into a named component with props, reuse it on other screens.
**Scope.** `components[]` on the project; an instance node `{ type: "Instance", componentId, props }`; edit-in-place updates all instances; detach.
**Layers.** schema, commands (extract, instantiate, detach, all invertible), renderer, simulator, codegen (one composable per component), companion, flow-lint (instance of a deleted component).

### S2.11 Template gallery

Starter projects (the fixtures grow into real templates: fitness, shop, notes, chat shell). Gallery in the project wizard with preview. Uses components from S2.10 where it helps.

### S2.12 GitHub export with PR flow

**Goal.** Export to a GitHub repository and open a pull request on re-export.
**Scope.** GitHub App or OAuth on the server, repo picker, push generated files to a branch, open a PR, three-way merge rule from `docs/DESIGN.md` §9.6.
**Needs approval.** The GitHub client library and the auth approach; secrets stay in `apps/server/.env` (never read or commit it). Cannot be end-to-end tested without a real repo: use a throwaway repo you name.

### S2.13 Accessibility overlay and responsive stress test

Overlay in the canvas: contrast, touch target size (48dp), missing labels, reading order. Stress test: render at small phone, large phone, tablet and font scale 1.4, report overflow and clipping. Findings feed flow-lint style warnings.

---

## Phase 3: Growth

Each item below is large; its session should start by splitting itself into sub-slices and getting that split approved.

- **S3.1** React Native (Expo) target (then Flutter): a second `codegen-*` package behind the same target interface.
- **S3.2** Real-time collaboration, comments and roles: needs a sync model on top of Commands.
- **S3.3** Cloud builds with TestFlight and Play internal testing handoff: macOS runner pool.
- **S3.4** Component SDK, marketplace and Figma import (frames to screens).
- **S3.5** Tablet and foldable layouts (skill: `adaptive`), localization editor.

---

## Handoff note (fill in at the end of each session)

Each finished session appends a short entry here, so the next session starts with the facts the code cannot tell it.

- **S2.1, S2.2** Drawer and modal share the `navigation.tabs` list and the back stack. Companion base screen under a sheet reads route params from the top entry (known gap). Generated apps use `Navigator.at(entry)` to avoid that.
- **S2.3** Guards are checked on arrival only (navigate, tab or menu select, start screen) and a redirect drops route params. `resolveGuards` in `packages/simulator` is the reference; S2.4 deep links should call the same check when a link arrives. An invalid condition lets people through (lint shows the error). Old API servers started before a schema change silently strip new fields from saved documents: restart the server before running E2E that posts a new fixture. Known small gaps: a redirect loop that returns to its origin keeps route args in the generated app (lint flags the loop as an error), and a straight chain of 9 or more guards is not linted.
- **S2.4** Deep links are custom-scheme only: `navigation.links { scheme, hosts }`, the route is the link path. `matchLink` in `packages/ppm` is the reference; `openLink` in `packages/simulator` is the landing behaviour (tab or menu destination selected, start screen alone, anything else pushed over the start screen; guards run first and a redirect drops params). Generated Kotlin mirrors both (`Links.kt`, `Navigator.handleLink`); the scheme and hosts are validated in the schema and again at codegen because they are written into the manifest and plist. Seen working on the Android emulator (cold start, running app via `onNewIntent`, a guarded target, an unknown link, an https link not claimed). On iOS (iPhone 17 simulator) an XCUITest that opens the link with `XCUIDevice.shared.system.open` saw "Workout #3" for `fitly://open/workout/3`, "Please sign in" for the guarded `/profile`, and no change or crash for an unknown link. That test path does not show the system "Open in app?" dialog that `simctl openurl` shows, so the dialog itself and the back stack after a link were not exercised on iOS. The UI test lived in a scratch copy, not in the repo. Known gaps: https App Links and Universal Links, query parameters, an "open URL" action, links from push; the companion preview ignores links; the generated app has no `BackHandler`, so system Back on a pushed screen leaves the app (older than this change); one cold start in five showed Home instead of the linked screen right after a fresh install and could not be reproduced; a raw non-BMP character next to a `%` escape in a link decodes differently in generated Kotlin than in the simulator.
- **S2.5** REST data sources are `dataSources[]` with sample rows; a List `source` may name a collection or a data source (`rowSets` in `packages/ppm` joins them). `dataState` in `packages/simulator` is the reference for what a source shows in the editor (sample rows, offline = error, forceable per source). Generated apps get `Data.kt`, `BuildSecrets.kt`, Ktor and the INTERNET permission only when a source exists. API keys are placeholders (`{{NAME}}`) resolved to empty constants in `BuildSecrets.kt`; the author must fill them in the generated project. POST sends no body yet (S2.6 form submit should add one). Known gaps: nested response objects, pagination, caching and retries, a `fetch` chained inside a `fetch`, fetch on screen open other than a bound List, the companion preview never errors or loads (it answers at once), and the `Data` loader scope is never cancelled. Devices: the generated app ran on an Android emulator and the iPhone 17 Pro simulator and showed the error path only (no crash; "Could not load: …", Reload set "last fetch failed"), because this Mac could not reach jsonplaceholder.typicode.com (TLS reset). The success path (rows, "last fetch ok") was not seen on a device: re-run `SAMPLE_REST=1 pnpm sample <dir>` on a network that reaches the API.
- **S2.6** Forms are a `Form` node (prop `key`, event `onSubmit`) holding `TextField`s with a `field` name; validators are plain props on the field (`required`, `email`, `minLength`, `maxLength`, `min`, `max`, `pattern`, `message`, `rule`, `ruleMessage`). `validateValue` in `packages/ppm/src/forms.ts` is the reference for checks and error texts; codegen emits them as Kotlin and the companion repeats them (`Validation.kt`, a test copies the cases). `$form.<key>.<field>`, `.error` and `$form.<key>.valid` are expression variables; errors show after the first edit. A `Button` with `submit: true` is disabled until valid and runs the form's `onSubmit`; `fetch` has `form: <key>` to send the fields as a JSON body on a POST source (generated `Data.kt` takes an optional body and reads a single JSON object as one row). Rules and the form sent by a fetch must be on the same screen (lint). Validators are props, so renaming a form key or field does not rewrite `$form` references (lint reports them). Known gaps (ADR 0023): the disabled submit gives no reason until a field is touched, JS and Kotlin regex classes differ slightly, companion keeps one text per form key, nested forms, Switch and checkbox validation, async validation. Devices: the generated signup app ran on an Android emulator and the iPhone 17 simulator; errors, masked passwords, the rule and the enabled button behaved as designed on both. Sign up ended on the error path ("signup failed") because this Mac cannot reach jsonplaceholder.typicode.com, so the POST success path and the received body were not seen on a device (the same gap as S2.5; re-run `SAMPLE_FORM=1 pnpm sample <dir>` on a network that reaches the API). The device run used the generator output before the review hardening (runCatching around patterns, `toDoubleOrNull`, name filtering); the hardened output was built for Android and iOS but not re-run on a device. Playwright: the 5 server-dependent specs (cloud, dashboard, guard sign-in, qr-decode, simulator) still fail against the long-running server on 8082, which looks stale; the same five failed before S2.6. A stale server also rejects or strips documents with `Form` nodes until it is rebuilt.
