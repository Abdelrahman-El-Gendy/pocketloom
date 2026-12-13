# Pocketloom: Visual Mobile App Builder

> *Weave screens, flows and device powers into real native apps, then export the code.*

**Document type:** Product and technical design plan
**Status:** Draft v1.0
**Date:** 2026-12-07

---

## 1. Name and Brand

### 1.1 Why "Pocketloom"
- **Pocket** is the handset. The product is about phones.
- **Loom** is a weaving machine. Screens (warp) and navigation flows (weft) are woven into one fabric, which is the app.
- It is short, easy to spell, and distinctive. It is not the name of a known app-builder product, but run a trademark and domain check before launch.

### 1.2 Brand direction
| Item | Direction |
|---|---|
| Tagline | "Design it. Weave it. Ship it." |
| Voice | Calm, precise, craft-oriented. No hype. |
| Logo idea | A rounded phone outline whose inner lines form a woven grid |
| Primary color | Indigo `#4F46E5` (trust and tooling) |
| Accent | Warm thread `#F59E0B`, used for flow connectors and selection |
| UI typography | Inter (editor chrome), JetBrains Mono (code view) |
| Domain ideas | `pocketloom.app`, `pocketloom.dev` |

---

## 2. Vision, Goals, Non-Goals

### 2.1 Vision
Let designers, product people and developers build the **structure and UI of a mobile app visually in the browser**. They preview it on a real phone in seconds. They export **clean, idiomatic, human-maintainable code** for iOS and Android, not a locked-in runtime.

### 2.2 Goals
1. Design screens inside accurate device frames (iOS and Android).
2. Build navigation flows visually (stack, tabs, drawer, modal, deep links).
3. Add and configure mobile components from a rich library.
4. Configure device capabilities (camera, location, push, and others) with auto-generated permission plumbing.
5. Preview live on a physical handset with hot updates.
6. Generate and export a cross-platform code project that builds with no Pocketloom dependency.

### 2.3 Non-goals (v1)
- Not a backend builder. Data is bound to REST/GraphQL endpoints or mock data.
- Not a game engine or a 3D/AR designer.
- Not a pixel-perfect Figma replacement. It is a component-first builder.
- No round-trip import of hand-edited exported code (see Section 12, Risks).
- No App Store or Play Store publishing automation in v1.

### 2.4 Target users
| Persona | Need |
|---|---|
| **Product designer** | Interactive prototype that becomes real code |
| **Mobile developer** | Skip boilerplate: screens, navigation, permissions |
| **Startup founder / PM** | A working MVP shell without hiring a full team |
| **Agency** | Fast client prototypes, then handoff to engineers |

### 2.5 Success metrics
- **Time to first preview:** under 5 minutes from sign-up.
- **Preview latency:** under 1 second from edit to handset.
- **Export success:** at least 95% of exported projects build on the first try (CI-verified).
- **Retention:** at least 30% of activated users return within 7 days.

---

## 3. Product Scope: Feature Map

```
Pocketloom
├── Projects & Workspace
│   ├── Project dashboard, templates, version history
│   └── Teams, roles, comments (Phase 3)
├── Design Canvas
│   ├── Device frames & orientations
│   ├── Layout engine (stack / flex-like / grid / scroll)
│   ├── Component palette + inspector
│   └── Theme & design tokens
├── Flow Builder
│   ├── Screen graph, with edges as transitions
│   ├── Navigators: stack, tabs, drawer, modal/sheet
│   └── Deep links, route params, guards
├── Logic & Data (light)
│   ├── State variables, bindings, simple actions
│   ├── Mock data & REST data sources
│   └── Form validation rules
├── Device Capabilities
│   ├── Camera, Photos, Location, Push, Biometrics, ...
│   └── Permission wizard + manifest generation
├── Preview
│   ├── In-browser device simulator
│   └── Live preview on handset (QR, companion app)
└── Export
    ├── Target selection (Compose MP / React Native / Flutter)
    ├── Code preview & diff
    └── ZIP / Git push / CI build check
```

---

## 4. Core Architecture

### 4.1 Central idea: a single Intermediate Representation (IR)

Everything in the editor reads and writes one **typed, versioned JSON document**: the **Pocketloom Project Model (PPM)**. Three things consume it:

1. **The editor canvas** renders it in the browser.
2. **The companion preview runtime** interprets it on a handset.
3. **The code generators** compile it to source code.

```
        ┌──────────────┐
        │  Editor UI   │  (React)
        └──────┬───────┘
               │ edits (commands)
        ┌──────▼───────┐        ┌──────────────────┐
        │  PPM (IR)    │───────►│ Preview Runtime  │ (handset)
        │ JSON + schema│        └──────────────────┘
        └──────┬───────┘
               │ compile
     ┌─────────┼───────────────┐
     ▼         ▼               ▼
 Compose MP  React Native    Flutter
 generator   generator       generator
```

Because the IR is the source of truth, adding a new export target or a new component means extending the IR once, not rewriting the editor.

### 4.2 System components

| Layer | Technology (recommended) | Notes |
|---|---|---|
| Web app | React 19 + TypeScript + Vite | Editor, flow builder, dashboard |
| State | Zustand + Immer; command pattern for undo/redo | Every edit is an invertible command |
| Canvas | DOM/CSS-based device renderer (not `<canvas>`) | Accessible, inspectable, easier text rendering |
| Collaboration (P3) | Yjs CRDT over WebSocket | Multiplayer cursors and comments |
| API | Ktor (Kotlin) or NestJS (TypeScript) | REST + WebSocket |
| Codegen engine | TypeScript package, pure functions | Runs in browser *and* server (same output) |
| Database | PostgreSQL (JSONB for PPM snapshots) | Plus Redis for sessions and pub/sub |
| Object storage | S3-compatible | Assets, exports, thumbnails |
| Preview relay | WebSocket service | Pushes IR diffs to connected handsets |
| Companion app | Kotlin Multiplatform + Compose Multiplatform | Interprets IR natively on iOS and Android |
| Build verification | Containerized CI workers (Gradle, Xcode on macOS runners) | Verifies exports compile |

> **Decision:** Running codegen as a shared TypeScript package in both browser and server gives instant "code view" while editing, plus deterministic server-side exports for ZIP/Git.

### 4.3 Data model (PPM) – simplified

```jsonc
{
  "schemaVersion": "1.0",
  "project": { "id": "prj_01", "name": "Fitly", "bundleId": "app.fitly" },
  "theme": {
    "colors": { "primary": "#4F46E5", "surface": "#FFFFFF", "onSurface": "#111827" },
    "typography": { "body": { "font": "Inter", "size": 16, "weight": 400 } },
    "radii": { "md": 12 },
    "spacing": [4, 8, 12, 16, 24, 32]
  },
  "screens": [
    {
      "id": "scr_home",
      "name": "Home",
      "route": "/home",
      "params": [],
      "root": {
        "id": "n_root", "type": "Column", "props": { "padding": 16, "gap": 12 },
        "children": [
          { "id": "n_title", "type": "Text", "props": { "text": "Today", "style": "headline" } },
          { "id": "n_btn", "type": "Button",
            "props": { "label": "Take photo", "variant": "filled" },
            "events": { "onPress": [{ "action": "capability.camera.capture", "into": "$photo" }] } }
        ]
      },
      "state": [{ "name": "photo", "type": "image?", "default": null }]
    }
  ],
  "navigation": {
    "root": { "type": "tabs", "items": [
      { "screen": "scr_home", "icon": "home", "label": "Home" },
      { "screen": "scr_profile", "icon": "user", "label": "Profile" }
    ]},
    "edges": [
      { "from": "scr_home", "trigger": "n_btn.onPress", "to": "scr_detail", "transition": "push" }
    ],
    "deepLinks": [{ "pattern": "fitly://item/{id}", "screen": "scr_detail" }]
  },
  "capabilities": { "camera": { "usage": "Capture workout photos" }, "location": { "mode": "whenInUse" } },
  "dataSources": [{ "id": "ds_api", "type": "rest", "baseUrl": "https://api.example.com" }]
}
```

Key rules:
- Every node has a **stable ID**, which is required for diffs, comments and codegen naming.
- Components are **platform-neutral** in the IR. Platform-specific looks (Material vs. Cupertino) come from a *platform style* setting at export.
- The schema is validated with JSON Schema/Zod and migrated through versioned migrations.

---

## 5. Editor UX Design

### 5.1 Layout of the workspace

```
┌────────────────────────────────────────────────────────────────────┐
│ Top bar: project ▾ | Design • Flow • Data | Device ▾ | ▶ Preview | Export │
├───────────┬──────────────────────────────────────┬─────────────────┤
│ Left rail │            CANVAS                    │  Inspector      │
│ • Screens │   ┌────────┐   ┌────────┐            │  • Properties   │
│ • Layers  │   │ iPhone │   │Pixel   │            │  • Layout       │
│ • Palette │   │ frame  │   │ frame  │            │  • Style/Theme  │
│ • Assets  │   └────────┘   └────────┘            │  • Events       │
│           │                                      │  • Capabilities │
├───────────┴──────────────────────────────────────┴─────────────────┤
│ Bottom drawer: Code view | Console | Problems | Data inspector      │
└────────────────────────────────────────────────────────────────────┘
```

### 5.2 Design canvas
- **Device frames:** iPhone (SE, 15/16, Pro Max, Dynamic Island), Pixel, Galaxy, plus small tablet and foldable (later). Frames show status bar, notch/cutout, home indicator, and safe areas.
- **Multi-screen board:** several screens side by side, pan and zoom with trackpad or space-drag.
- **Dual platform preview:** toggle or show iOS and Android side by side to see platform adaptive differences.
- **Drop and snap:** drag from the palette; drop targets highlight valid containers. Blue insertion lines show where the component will land.
- **Layout model:** a flex-like system (Row, Column, Box/Stack, Grid, Scroll, Spacer) instead of absolute positioning. It maps cleanly to Compose, SwiftUI-like layouts, Flutter and RN. An optional absolute "overlay" container is allowed with constraint anchors.
- **Responsive checks:** font scale (up to 200%), dark mode, RTL, small and large screens, landscape. Shown as a toggleable "stress test" strip.
- **Accessibility overlay:** shows touch target sizes (flag under 48dp), contrast ratios, and missing labels.

### 5.3 Component palette (v1)

| Category | Components |
|---|---|
| **Layout** | Column, Row, Box, Grid, Scroll, Spacer, Divider, SafeArea |
| **Content** | Text, Image, Icon, Avatar, Badge, Card, Chip |
| **Input** | Button, IconButton, TextField, Checkbox, Switch, Radio, Slider, Dropdown, Date/Time picker, SearchBar |
| **Lists** | List, Grid list, Carousel, Section header, Pull-to-refresh, Empty state |
| **Navigation** | TopAppBar, TabBar / BottomNav, Drawer, Segmented control, FAB |
| **Feedback** | Dialog, Bottom sheet, Snackbar/Toast, Progress, Skeleton loader |
| **Media** | Video, Audio player, Map, Camera view |
| **Device-backed** | Camera capture, Photo picker, Location map, QR scanner, Biometric prompt |
| **Composite** | Login form, Profile header, Settings list, Onboarding pager (templates) |

Each component definition (a **Component Spec**) declares:
- Props with types, defaults, and inspector control type
- Slots (children rules, such as "Card accepts any")
- Events (onPress, onChange, and so on)
- Accessibility defaults
- **Per-target codegen templates** (Compose / RN / Flutter) and **preview renderer mapping**

This spec-driven design lets a new component be added in one file, with the palette, inspector, preview and codegen picking it up automatically.

### 5.4 Inspector panels
- **Properties:** typed controls (color swatches linked to theme tokens, spacing from the scale, font from typography styles).
- **Layout:** size mode (fill / hug / fixed), alignment, padding and margin, weight.
- **Events and actions:** a visual "when X → do Y" builder. Actions: navigate, go back, set state, call data source, show dialog/snackbar, run capability.
- **Conditions:** visibility bindings (`if $user.loggedIn`), simple expression editor with autocomplete.
- **Responsive overrides:** per size class (compact / medium / expanded).

### 5.5 Design tokens and theming
- Central theme editor (colors, typography, shapes, spacing, elevation) with light and dark variants.
- Components reference **tokens, not raw values**. Changing the primary color updates everything.
- Material 3 and Cupertino-flavored presets, plus custom.

### 5.6 Keyboard and productivity
- Undo/redo (unlimited, per project), copy/paste across screens and projects, multi-select, group/ungroup, align/distribute, duplicate screen, component extraction ("Make reusable"), command palette (`Cmd/Ctrl+K`).

---

## 6. Navigation Flow Builder

A dedicated **Flow view** is a node graph. Each node is a screen thumbnail; edges are transitions.

### 6.1 Concepts
| Concept | Behavior |
|---|---|
| **Navigator** | Container of screens: *Stack*, *Tabs*, *Drawer*, *Modal group*. Navigators nest (Tabs → each tab has its own Stack). |
| **Edge** | Created by dragging from a component's event handle to a screen. Stores trigger, target, transition (push, modal, replace, fade, slide-up), and parameters. |
| **Route params** | Typed (`itemId: string`). The target screen exposes them as bindable variables. |
| **Deep links** | URL patterns mapped to screens, with parameter extraction. Validated for conflicts. |
| **Guards** | Conditions like "requires login" that redirect elsewhere. |
| **Entry point** | Marked start screen, with optional splash and onboarding branches. |

### 6.2 Flow validation ("Flow lint")
- Unreachable screens, dead-end screens with no back path, duplicate routes, missing params, cycles in modal stacks, and tab screens without icons or labels.
- Shown live in the Problems panel; **export is blocked on errors, allowed on warnings**.

### 6.3 Flow-to-code mapping
| Flow concept | Compose MP | React Native | Flutter |
|---|---|---|---|
| Stack | Navigation 3 / NavDisplay | React Navigation Native Stack | `Navigator` / `go_router` |
| Tabs | `NavigationBar` + nested back stacks | Bottom Tabs | `NavigationBar` + `StatefulShellRoute` |
| Drawer | `ModalNavigationDrawer` | Drawer navigator | `Drawer` |
| Deep link | Intent filters / Universal Links + route parser | `linking` config | `go_router` paths |

---

## 7. Device Capabilities Configuration

A **Capabilities** panel lets users toggle device features. Each capability is a **Capability Module** with its own config UI, runtime stub for preview, and generated code and manifest entries.

### 7.1 Capability catalog

| Capability | Config options | Generated artifacts |
|---|---|---|
| **Camera** | Photo/video, front/back, flash, quality | Permission strings, camera wrapper, `CameraView` component |
| **Photo library** | Single/multi pick, media types | Picker integration, limited-access handling on iOS |
| **Location** | When-in-use / always, accuracy, background | Permissions, location provider, optional map |
| **Push notifications** | FCM + APNs, topics, channels (Android), rich content | Firebase setup, token registration, handler, Android channels |
| **Biometrics** | Face/Touch/Fingerprint, fallback to passcode | Prompt wrapper, `NSFaceIDUsageDescription` |
| **Local notifications** | Schedules, actions | Scheduler wrapper |
| **Contacts / Calendar** | Read / write scope | Permissions and wrapper |
| **File storage** | Key-value, secure storage, files | DataStore/Keychain wrappers |
| **Sensors** | Accelerometer, gyro, step count | Sensor streams |
| **Haptics, Share sheet, Clipboard** | Simple toggles | Thin wrappers |
| **Microphone** | Recording, speech | Permissions and recorder wrapper |
| **Network state** | Online/offline detection | Reachability wrapper |

### 7.2 Permission wizard
For each enabled capability the wizard asks for the **user-facing reason string** (required by iOS and good practice on Android). It then generates:
- `Info.plist` keys (`NSCameraUsageDescription`, `NSLocationWhenInUseUsageDescription`, ...)
- `AndroidManifest.xml` `<uses-permission>` entries and `<uses-feature>` flags
- A **pre-permission rationale screen** (optional template), plus denied and permanently-denied handling
- A **Permissions Report** in the export summary, useful for store privacy forms (Apple privacy manifest, Play Data Safety)

### 7.3 Capability actions in the flow
Capabilities surface as actions and data sources in the inspector. Examples: `camera.capture → $photo`, `location.current → $coords`, `push.requestPermission`, `biometric.authenticate → onSuccess / onFail`.

### 7.4 Simulated capabilities in the browser
The in-browser simulator offers a **device panel** with:
- Fake location picker (map pin, route playback)
- Camera: webcam, uploaded image, or sample image
- Push: "Send test notification" button
- Biometric: succeed / fail toggle
- Permission states: granted / denied / not-determined, so users can test every branch

---

## 8. Preview System

### 8.1 Level 1: In-browser simulator
- Renders the IR via the same React renderer as the canvas, in "interactive mode".
- Executes actions, navigation, state and mock data. Supports dark mode, orientation, font scale and device switching.
- Instant, with no network or install required.

### 8.2 Level 2: Live preview on a handset
1. User clicks **Preview on device** and a QR code and 6-character code appear.
2. User opens the **Pocketloom Companion** app (iOS and Android, built with Compose Multiplatform) and scans the code.
3. The companion connects to the **preview relay** over WebSocket and downloads the PPM.
4. The companion's **native IR interpreter** renders using real native widgets and invokes real device APIs (camera, location, and so on).
5. Edits stream as **IR patches (JSON Patch / CRDT updates)**. The handset updates in under 1 second without reload and preserves navigation state.

Companion details:
- Shake gesture opens the dev menu (reload, reset state, show bounds, copy logs).
- Console logs and errors stream back to the browser's Console panel.
- Permission prompts are real OS prompts (the companion declares all permissions up front; the preview shows the project's reason strings).
- A **fidelity badge** in the editor notes where preview and exported code may differ (for example, a custom component only approximated in preview).

### 8.3 Level 3: Real build (post-export)
"Build & install" uses cloud CI to produce a debug APK (and a TestFlight/ad-hoc iOS build in later phases). This is the highest-fidelity check and is separate from live preview.

---

## 9. Code Generation and Export

### 9.1 Target strategy

| Priority | Target | Why |
|---|---|---|
| **P1 (MVP)** | **Kotlin Multiplatform + Compose Multiplatform** | One codebase for Android and iOS, strongly typed, close to native, and a natural fit for a declarative IR |
| **P2** | **React Native (Expo, TypeScript)** | Largest web-dev talent pool |
| **P3** | **Flutter (Dart)** | Strong UI fidelity, popular for agencies |

Ship **one target excellently** before adding others. The generator interface is the same for all (see 9.2).

### 9.2 Generator pipeline

```
PPM ──► Validate ──► Normalize ──► Resolve tokens/bindings
    ──► Build Target AST ──► Emit files ──► Format ──► Verify
```

1. **Validate:** schema check plus flow lint plus capability check.
2. **Normalize:** expand reusable components, resolve theme tokens, assign deterministic names.
3. **Build Target AST:** generators create a small code AST (not string concatenation), so output is well-formed and consistently indented. Templates exist only for boilerplate files.
4. **Emit:** write files to a virtual file system.
5. **Format:** `ktlint`/`prettier`/`dart format`, run in WASM or a worker.
6. **Verify (server):** compile in a sandbox. Failure is reported as a generator bug, not a user error.

### 9.3 Output project structure (Compose Multiplatform example)

```
fitly/
├── README.md                  # build & run instructions, permissions report
├── settings.gradle.kts
├── gradle/libs.versions.toml  # version catalog
├── composeApp/
│   └── src/
│       ├── commonMain/kotlin/app/fitly/
│       │   ├── App.kt                    # root composable + navigation host
│       │   ├── navigation/Routes.kt      # typed routes, deep links
│       │   ├── theme/{Color,Type,Theme}.kt
│       │   ├── screens/home/{HomeScreen.kt,HomeState.kt,HomeViewModel.kt}
│       │   ├── components/               # extracted reusable components
│       │   ├── data/{ApiClient.kt,Models.kt}   # Ktor client from data sources
│       │   └── platform/                 # expect declarations (Camera, Location, Push)
│       ├── androidMain/                  # actual implementations + AndroidManifest.xml
│       └── iosMain/                      # actual implementations
├── iosApp/                               # Xcode project + Info.plist
└── .github/workflows/build.yml           # CI template (optional)
```

### 9.4 Code quality rules (non-negotiable)
- **Readable:** meaningful names from screen and component names, with no `Node_8f3a` identifiers.
- **Idiomatic:** state hoisting, unidirectional data flow, one ViewModel per screen, stable keys in lists.
- **Zero runtime lock-in:** only standard libraries (Compose, Ktor, Koin or manual DI, Coil). **No Pocketloom runtime dependency.**
- **Deterministic:** the same IR always produces byte-identical output, so exports are diffable in Git.
- **Marked regions:** generated files carry a header comment. Users may add `// pocketloom:keep` blocks that survive re-export (see 9.6).
- **Tests included:** basic screen smoke tests and navigation tests are generated.

### 9.5 Export options
- **Download ZIP**
- **Push to GitHub/GitLab** (OAuth; creates a repo or branch and opens a PR for re-exports)
- **Open in IDE links:** Android Studio / Xcode / VS Code instructions
- **Export report:** warnings, unsupported features per target, permissions and store-form hints, dependency list with licenses
- **Code preview and diff:** see generated files and a diff versus the previous export before downloading

### 9.6 Re-export strategy (important design decision)
Full two-way sync is a trap. v1 uses a **one-way plus protected-regions** model:
- Generated *UI and navigation* files are overwritten on re-export.
- Developer-owned files (business logic, custom ViewModels) are generated **once** and never overwritten. Pocketloom emits stable interfaces they can fill in.
- Custom code sits in `// pocketloom:keep` regions, and the Git PR flow shows conflicts clearly.
- Documented clearly in the UI: *"Design here, logic there."*

---

## 10. Backend, APIs and Security

### 10.1 Services
| Service | Responsibility |
|---|---|
| Auth | OAuth (Google/GitHub), email magic link, SSO (enterprise, later) |
| Project API | CRUD, versions, templates, sharing |
| Asset service | Uploads, image optimization, icon sets |
| Codegen service | Server-side export jobs, queue-based |
| Preview relay | WebSocket rooms keyed by session code |
| Build workers | Sandboxed compile verification |

### 10.2 Representative endpoints
```
POST   /v1/projects                       create
GET    /v1/projects/{id}                  fetch PPM
PATCH  /v1/projects/{id}                  apply patch (JSON Patch)
GET    /v1/projects/{id}/versions         history
POST   /v1/projects/{id}/exports          { target, options } → job id
GET    /v1/exports/{jobId}                status + download URL
POST   /v1/preview/sessions               → { code, qrPayload, wsUrl }
WS     /v1/preview/{code}                 IR patches ↔ companion
```

### 10.3 Security and privacy
- Project data is isolated per workspace. Presigned URLs for downloads expire in minutes.
- Preview session codes are short-lived (10 min), single-workspace, and revocable.
- Build workers run in **network-restricted, ephemeral sandboxes**, because user-supplied reason strings and asset names must be sanitized and never executed.
- Generated code **never embeds secrets**. API keys are placeholders read from a `local.properties` / `.xcconfig` / env file that is Git-ignored.
- Generated strings are escaped per language to prevent injection into source files.
- Standard hygiene: rate limiting, audit log, GDPR export and delete, dependency scanning.

---

## 11. Quality, Testing and Observability

| Area | Strategy |
|---|---|
| **Schema** | JSON Schema + property-based tests (random valid PPMs must validate, migrate, and generate) |
| **Codegen** | **Golden-file snapshot tests** per component and per template app; every PR diffs the generated output |
| **Compile matrix** | Nightly CI compiles generated sample apps on Android (Gradle) and iOS (Xcode) |
| **Editor** | Playwright E2E for drag and drop, undo/redo, flow editing |
| **Preview parity** | Visual regression: browser render vs. companion render of the same screens, with a tolerance threshold |
| **Performance** | Canvas stays at 60fps with 50 screens and 2,000 nodes. Virtualize off-screen frames |
| **Telemetry** | Opt-in analytics: activation funnel, export success and failure by target, preview latency |
| **Dogfooding** | Rebuild Pocketloom's own Companion onboarding screens with Pocketloom |

---

## 12. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Preview and exported code look different | Loss of trust | Share the component spec between renderer and generators, run parity tests, show a fidelity badge |
| Two-way sync demand | Scope explosion | Be explicit: one-way plus protected regions. Revisit after v1 data |
| Generated code feels "robotic" | Developers reject output | Invest in AST-based emitters, idiomatic templates, and review by senior mobile engineers |
| Native iOS builds need macOS runners | Cost and complexity | Android and Compose preview first. iOS cloud builds in Phase 3 via a macOS runner pool. iOS code export works from day one |
| Framework version churn (Compose, RN, Flutter, AGP) | Broken exports | Pinned version catalogs per Pocketloom release, nightly compile matrix, upgrade bot |
| Store policy and permissions | Rejected apps | Permissions Report, privacy manifest generation, reason-string validation |
| Component library breadth | Slow adoption | Spec-driven components, a curated v1 set, and a community component SDK later |
| Companion app store review (it runs "dynamic UI") | Distribution risk | Interpret only declarative data (no downloaded executable code), the same model as design-preview apps. Check store guidelines early |

---

## 13. Roadmap

### Phase 0: Foundations (4 to 6 weeks)
- PPM schema v1, JSON Schema, migrations
- Component Spec format and 15 core components
- Editor shell, device frames, drag and drop, inspector, undo/redo
- Project persistence and auth

**Status (Phase 0 tracker).**

| Item | State |
|---|---|
| PPM schema v1, JSON Schema, migrations | Done (`packages/ppm`) |
| Component Spec format, 15 core components | Done (`packages/component-specs`) |
| Editor shell, device frames, pan/zoom, inspector, undo/redo | Done (drag and drop, palette, selection, undo/redo) |
| Project persistence and auth | Done (magic link in dev mode, autosave, offline retry queue) |
| Compose codegen thin slice (builds for Android and iOS) | Done |
| Preview relay and companion app (Android + iOS) | Done (QR scan on Android and iOS, deep links, typed code) |
| Phase 1 rails: flow lint, expression language, boundary checks | Done |
| Tooling: ktlint for the companion, `pnpm new:package`, `pnpm new:component-spec` | Done |

**Exit criteria:** design a 3-screen app and see it in the browser simulator. (Browser simulator is Phase 1; the in-editor device-frame canvas and handset preview exist.)

### Phase 1: MVP (8 to 10 weeks)
- Flow builder (stack and tabs), route params, flow lint
- Theme and tokens, dark mode
- State variables, basic actions, mock data
- Capabilities: **Camera, Location, Push** with permission wizard
- **Compose Multiplatform generator** and ZIP export, with code preview
- In-browser simulator with device panel
- Compile verification in CI

**Status (Phase 1 tracker).**

| Item | State |
|---|---|
| Flow builder (stack and tabs), route params, flow lint | Done (Flow view, `$route.<param>`, tabs in generated Compose and in the companion preview) |
| Theme and tokens, dark mode | Done (colours, radius, font family, text scale, spacing, card elevation) |
| State variables, basic actions | Done |
| Mock data (collections, List `source`, `$item`) | Done: Data tab, canvas and simulator, generated `MockData.kt`, companion app (see ADR 0014) |
| Capabilities (Camera, Location, Push) with permission wizard | Done (Access tab; Android manifest and runtime flow; iOS usage strings and requests) |
| Compose Multiplatform generator, code preview, ZIP export | Done (includes an iOS host project) |
| In-browser simulator | Done (Run view, device panel: online, location, camera, permission states; see ADR 0015) |
| Projects dashboard and new-project wizard | Done (`/projects`, `/new`; sign-in now lands on the dashboard) |
| Compile verification in CI | Jobs for Android and iOS written; never run (no git remote). Verified locally on emulator and simulator |

**Exit criteria:** an exported project builds and runs on Android and iOS and matches the design.

### Phase 2: Beta (8 to 10 weeks)
- Companion app with live handset preview over QR
- Drawer and modal navigators, deep links, guards
- REST data sources, forms and validation
- Remaining capabilities (biometrics, contacts, storage, sensors, and others)
- GitHub export with PR flow, reusable components, template gallery
- Accessibility overlay and responsive stress test

**Status (Phase 2 tracker).**

| Item | State |
|---|---|
| Companion app with live handset preview over QR | Done in Phase 1 |
| Drawer navigator | Done (Flow panel, simulator, generated Compose, companion; see ADR 0017) |
| Modal screens | Done (Flow panel, simulator, generated Compose, companion; see ADR 0018) |
| Screen guards | Done (Flow panel, simulator, generated Compose, companion; see ADR 0019) |
| Deep links | Done (Flow panel, simulator, generated Compose for Android and iOS; see ADR 0021) |
| REST data sources | Done (Data tab, `fetch` action, `$data` expressions, simulator states, generated Ktor client; see ADR 0022) |
| Forms and validation | Done (`Form` node, validators on `TextField`, `$form` expressions, simulator, generated Compose and companion; see ADR 0023) |
| Remaining capabilities | Not started |
| GitHub export, reusable components, template gallery | Not started |
| Accessibility overlay and responsive stress test | Not started |

### Phase 3: Growth (ongoing)
- React Native (Expo) target, then Flutter
- Real-time collaboration, comments, roles
- Cloud builds with TestFlight/Play internal testing handoff
- Component SDK and marketplace, Figma import (frames → screens)
- Tablet and foldable layouts, localization editor

---

## 14. Team and Effort (rough)

| Role | Count (MVP) |
|---|---|
| Frontend engineers (editor/canvas) | 2 |
| Compiler/codegen engineer | 1 to 2 |
| Mobile engineers (companion, KMP, capabilities) | 2 |
| Backend/DevOps | 1 |
| Product designer | 1 |
| PM (part-time) | 1 |

A 7 to 8 person team can reach the MVP in roughly **5 to 6 months**.

---

## 15. Open Questions
1. Should the first export target match the team's strength (Compose Multiplatform) or the largest market (React Native)? **Recommendation: Compose Multiplatform.** Its typed output, shared Android/iOS code and shared Kotlin tooling are the strongest differentiator.
2. How much logic belongs in the visual tool before it becomes a programming language? **Recommendation:** state, conditions, and a fixed action set. Escape hatch is custom code stubs in the export.
3. Pricing: free for design and preview, paid for export, Git integration, team features.
4. Should the companion app be white-labelable for agencies?

---

## 16. Glossary
- **PPM:** Pocketloom Project Model, the JSON IR that is the single source of truth.
- **Component Spec:** declarative definition of a component's props, slots, events, preview mapping and per-target code templates.
- **Capability Module:** a device feature with config UI, simulator, runtime stub, and codegen.
- **Companion:** the native handset app that live-renders a PPM for preview.
- **Protected region:** a block in generated code that re-export preserves.
