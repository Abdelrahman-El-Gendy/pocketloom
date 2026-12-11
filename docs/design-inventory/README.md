# Design inventory: Claude Design project vs. what is built

Source: Claude Design project `9ebac974-cdae-441a-9b98-d2c1e76183eb` (read through DesignSync on 2026-12-11).
This file lists everything the project contains, and for each item says whether the repo matches it.
Status words: **Done** (matches), **Partial** (exists, looks or behaves differently), **Missing** (not built).

> Earlier work exported the **design system** (tokens, fonts, editor chrome). It did **not** build the
> 14 handset screens or most of the account/project screens below. That is the main reason the app does not look like the design.

## 1. What the design project contains

| Path                                                                                  | What it is                                                                                              | Pulled into the repo?                         |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `tokens/pocketloom.css`, `pocketloom.tokens.json`, `user-theme.schema.json`           | Layer A tokens and Layer B user-theme schema                                                            | Yes: `packages/tokens`, `docs/design-system/` |
| `Pocketloom Design System.dc.html`, `export/Pocketloom-Design-System.html`            | Design-system page (tokens, components, templates)                                                      | Tokens only; no component page reproduced     |
| `Pocketloom Mobile v2.dc.html` (+ v1)                                                 | Handset app prototype: 14 screens, iOS and Android, light and dark                                      | **No**                                        |
| `PocketloomPhoneV2.dc.html` (+ `PocketloomPhone.dc.html`)                             | The phone component every frame imports (83 KB)                                                         | **No**                                        |
| `Pocketloom Figma Export v2.dc.html`, `export/*.html`                                 | The same 14 screens as 56 Figma frames (390 × 844): `ios/light/01 Sign in` … `android/dark/14 Settings` | **No**                                        |
| `screenshots/01-m2.png`, `02-m2.png`                                                  | Reference screenshots of Mobile v2                                                                      | **No** (binary; not fetched)                  |
| `uploads/Pocketloom-Design-Plan.md`, `-Design-System-Prompt.md`, `-Screens-Prompt.md` | Product spec, and the build order for editor screens F0–S30                                             | Plan lives in `docs/DESIGN.md`                |
| `_ds/classical-…/`                                                                    | An unrelated "Classical" system (gold accent) used by the export page only                              | Not needed                                    |

Fonts: Cormorant Garamond 400/600 (headings), Lora 400/600/italic (body), JetBrains Mono 400/500 (logs, code).
Icons (Lucide, 25): `chevron-left chevron-right chevron-down search folder scan-line message-square sliders-horizontal mail play package camera map-pin bell home user refresh-cw rotate-ccw square-dashed terminal shield log-out smartphone send check`.

**Two palettes exist, pick one.** Mobile v2 uses indigo action `#4f46e5` with an amber "thread" `#d97706` (this is what `packages/tokens` already has). The Figma Export v2 page restyles the same screens with a Classical gold accent `#b68235`. The repo follows Mobile v2; treat the gold variant as an alternative unless you say otherwise.

Type scale to match (Figma Export v2): Display 46/1 Cormorant 400 · Title large 36 · Title 24 · Card title 20 · Button 17 (Cormorant 600) · Body 15/1.5 Lora · Small 13 · Caption 12 · Kicker 10.5 caps +0.1em · Mono 11.5. Spacing 4.6, 9.2, 13.8, 18.4, 27.6, 36.8 px.

The Fitly preview inside the phone is **Layer B**: it uses Fitly's own teal theme (`#0f766e` light, `#5eead4` dark) and the platform font, never the chrome tokens.

## 2. Handset app (the Companion), 14 screens × 4 variants

Variants per screen: iOS light, iOS dark, Android light, Android dark. Repo now: all 14 screens in Compose Multiplatform using the Pocketloom handset palette (`Theme.kt`) and fonts; the user's project preview stays Layer B (Material, driven by the project theme).

| #   | Design screen      | What it shows                                                                    | Repo status                                                                                                                                                             |
| --- | ------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Sign in            | Magic link first, Google/GitHub secondary, invalid-email and link-sent states    | **Partial** (screen, validation and link-sent state done; `TODO(auth)`: no real magic link, Google/GitHub or Continue just open Projects)                               |
| 02  | Projects           | Workspace switcher, status tags (shared/exported/draft), recent exports          | **Partial** (screen done on local sample data in `SampleData.kt`; `GET /v1/projects` needs the web session cookie the companion lacks)                                  |
| 03  | Project            | Hub: start live preview, screens, comments, current export                       | **Partial** (screen done; sample project data; comment count and export row come from the sample repositories)                                                          |
| 04  | Scan or enter code | Viewfinder for the QR, 6-character fallback, 10-minute expiry                    | **Done** (viewfinder with amber corners over the real `QrScanner`, 6-box code input, expiry note, recent sessions are real in-memory pairings; pairing logic unchanged) |
| 05  | Connecting         | Three steps: session, model download, native render                              | **Done** (3-step list driven by real session events: socket open, snapshot received, first frame)                                                                       |
| 06  | Connected          | Paired editor and edit-to-handset latency                                        | **Partial** (card shows the editor host and revision; no edit-to-handset latency because relay messages carry no timestamp)                                             |
| 07  | Live preview       | Fitly running natively; the **Live bar** is the only Pocketloom chrome           | **Partial** (Live bar with pulse, project name and revision; opens the menu on tap; no latency number, no shake detection)                                              |
| 08  | Permission prompt  | Real OS prompt with the project's reason string                                  | **Done** (iOS alert and Android dialog variants chosen by platform; project reason text; answers feed the runtime)                                                      |
| 09  | Developer menu     | Reload, reset, bounds, console, permissions, disconnect (from Live bar or shake) | **Done** (Reload reconnects and resets the runtime, Reset state, layout bounds, console count, Permissions, Disconnect)                                                 |
| 10  | Remote console     | Streaming logs with labelled levels                                              | **Partial** (real runtime and session events with All/Warnings/Errors/Clear; entries stay on the phone, the server has no log channel)                                  |
| 11  | Permission states  | Force granted/denied/not-asked per capability                                    | **Done** (per-capability Granted/Denied/Not asked overrides in `AppRuntime`, Reset all, unit tested)                                                                    |
| 12  | Review             | Comment threads pinned in the editor; reply, mention, resolve                    | **Partial** (screen and local resolve/reply/expand done on sample data behind `ReviewRepository`; no backend)                                                           |
| 13  | Export status      | Pipeline progress, warnings, history with retry                                  | **Partial** (screen and animated steps done on sample data behind `ExportRepository`; no backend)                                                                       |
| 14  | Settings           | Appearance, preview behaviour, notifications, paired editors                     | **Partial** (appearance really applies; toggles, profile and sign out are in-memory/sample; paired editors show the live session)                                       |

Summary: 5 Done (04, 05, 08, 09, 11), 9 Partial (01, 02, 03, 06, 07, 10, 12, 13, 14), 0 Missing. Partial means a mocked data source or a missing backend, listed in each row.

## 3. Editor (web), screens from the Screens Prompt

| Prompt id | Screen                                                | Repo status                                                                                  |
| --------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| F0/F1     | App shell, store, command pattern, autosave           | **Done** (`Editor.tsx`, `store.ts`; no Data mode tab, no left rail "Assets")                 |
| S01       | Sign in / sign up                                     | **Partial** (`Auth.tsx` magic link only; no Google/GitHub, no rate-limit state)              |
| S02, S03  | Onboarding, workspace picker                          | **Missing**                                                                                  |
| S04       | Projects dashboard                                    | **Partial** (`/projects`: grid and list, search, sort, start-screen thumbnails, rename, duplicate, delete with confirm, empty, loading and error states; no filters, status tags or recent-exports strip) |
| S05, S06  | Template gallery, new-project wizard                  | **Partial** (`/new`: name, bundle ID validation, theme preset, 4 templates, review; no gallery with previews; no platform or device step because the project model has no such fields) |
| S07       | Design canvas                                         | **Partial** (one device frame; no multi-frame canvas, rulers, zoom/pan)                      |
| S08       | Palette, layers, assets                               | **Partial** (palette + layers done; assets missing)                                          |
| S09       | Inspector                                             | **Partial** (properties and events; no Layout/Style/Accessibility tabs)                      |
| S10       | Theme and tokens                                      | **Partial** (colours, radius, dark; typography/spacing/elevation missing)                    |
| S11       | Screen manager                                        | **Partial** (add/rename/start screen in the Flow view; no thumbnails, no "make reusable")    |
| S12       | Flow builder                                          | **Done** for stack and tabs; drawer/modal groups missing                                     |
| S13       | Route params, deep links, guards                      | **Partial** (params done; deep links and guards missing)                                     |
| S14       | State and actions                                     | **Done** (basic); no derived values or branches                                              |
| S15       | Data sources, mock data                               | **Missing**                                                                                  |
| S16, S17  | Capabilities, permission wizard                       | **Done** for Camera, Location, Push (`CapabilitiesPanel.tsx`); other 10 capabilities missing |
| S18       | Simulator                                             | **Partial** (Run view with device panel for online, location, camera and permission states; no map pin, route playback, webcam, test push)                   |
| S19       | Handset preview (QR)                                  | **Partial** (QR + code; no device list, latency, remote console)                             |
| S20       | Code view                                             | **Partial** (drawer; no file tree search, diff, jump-to-node)                                |
| S21, S22  | Export wizard, history, GitHub                        | **Partial** (ZIP button only)                                                                |
| S23       | Problems panel                                        | **Partial** (flow lint list; no accessibility checks, no quick fixes)                        |
| S24–S28   | Version history, sharing, comments, settings, billing | **Missing**                                                                                  |
| S29       | Command palette                                       | **Missing**                                                                                  |
| S30       | System states (404, offline, conflict …)              | **Missing**                                                                                  |

## 4. Plan to match the design

Order by visible impact; each step is a commit with tests.

1. **Theme the companion with Pocketloom tokens** (colours, Cormorant/Lora/JetBrains Mono as bundled Compose resources, outlined controls, light and dark). Fixes the look of 04, 05, 07, 08 at once. Needs the three font files added (assets, not a dependency).
2. **Live bar and developer menu** (07, 09), then **Connecting/Connected** steps (05, 06) and the **scan viewfinder + expiry** (04).
3. **Console and permission states** (10, 11): needs a small server log channel and a per-capability state override in `AppRuntime`.
4. **Projects, Project hub, Settings** (02, 03, 14) using the existing API; **Sign in** (01).
5. **Review and Export status** (12, 13): need new server models (comments, export records); decide scope first.
6. **Editor gaps** in the order theme extras (S10) → multi-frame canvas (S07).

Open questions: which palette (indigo, as built, or gold); whether comments and export history are in scope for Phase 2; Google/GitHub buttons need brand assets.
