# Pocketloom

Browser-based visual mobile-app builder: TypeScript monorepo (web editor, Fastify server, code generator) plus a small Kotlin Multiplatform companion app for handset preview. Plan: `docs/DESIGN.md`. Architecture and ADRs: `docs/architecture.md`, `docs/adr/`.

## Commands

- `pnpm exec biome check --write .` lint + format (must be clean before committing)
- `pnpm exec turbo run typecheck test` typecheck and unit tests, all packages
- `pnpm boundaries` import-boundary check (dependency-cruiser)
- `cd apps/web && E2E_API_URL=http://localhost:8082 pnpm e2e` Playwright (needs the server on 8082)
- `SAMPLE_STATE=1 pnpm sample .sample` then `cd .sample && ./gradlew :androidApp:assembleDebug` proves generated Kotlin compiles
- Run the verify skill (`/verify`) to do all of it.

## Architecture rules (enforced by `pnpm boundaries`)

- `ppm` (Zod schema, theme resolution), `expression` and `ppm-commands` are pure: no React, no DOM, no network.
- Every document edit is an invertible **Command** in `packages/ppm-commands`; the UI never mutates the document directly. Undo, redo and autosave depend on it.
- Component specs are data (`packages/component-specs`); renderer and codegen read them.
- Codegen is deterministic and covered by golden snapshots. Generated code must not depend on Pocketloom or contain secrets.
- A string prop starting with `=` is an expression binding (`=\`Hi ${$state.name}\``); `==`escapes a literal`=`.
- User theme (Layer B) is stored in `theme.tokens` (`role`, `dark.role`, `radius`); resolve it with `resolveTheme`, never read raw keys.

## Design system

Tokens live in `packages/tokens/src/pocketloom.css`. Editor chrome (Layer A: `--bg --tx --pri --thr ...`) and the user's canvas theme (Layer B: `--ppm-*`) must never mix. No hard-coded colours, sizes, radii or fonts that a token carries. Details: `docs/design-system/README.md`.

## Android skills (installed in `~/.claude/skills`)

When changing what the generator emits for Android, consult these first: `edge-to-edge` (insets, IME), `android-permissions-security` (manifest and runtime-permission flow), `camerax` (Camera capability), `navigation-3` (navigation code), `adaptive` (tablet/foldable), `jetpack-compose-performance`, `testing-setup`, `android-cli`. `agp-9-upgrade` excludes KMP projects, so it does not apply here.

## iOS skills (installed in `~/.claude/skills`)

When changing the iOS host (`apps/companion/iosApp`) or anything the generator emits for iOS, consult: `swiftui-pro` and `swiftui-expert-skill` (SwiftUI), `swiftui-uikit-interop` (hosting the Compose view controller, `UIKitView`), `push-notifications`, `permissionkit` (Info.plist usage strings, permission flow), `vision-framework` (barcode/QR), `swift-concurrency`, `swift-testing-expert`, `ios-simulator`, `ios-accessibility`, `swift-security`, `app-store-review`. The iOS UI is Compose Multiplatform, so SwiftUI guidance applies only to the thin host and native interop.

## Local environment gotchas

- Port 8081 is taken by an unrelated Java process: run the API with `PORT=8082`. Do not kill it.
- Android emulator reaches the host at `10.0.2.2`; iOS simulator at `localhost`.
- Another Android emulator (`emulator-5554`) belongs to the developer: only use the one you started.
- pnpm 12 blocks dependency build scripts; allow them in `pnpm-workspace.yaml` `allowBuilds`. Wrap `pnpm add` / `changeset` in `timeout`.

## Working agreements

- Work on `dev`, never on `main`. The user pushes `dev`; GitHub opens the PR into `main` and merges it after CI passes (`docs/PHASES.md`, "Shipping").
- Roadmap work runs one phase per session from `docs/PHASES.md` via `/phase-workflow <id>`: plan, wait for approval, then build.
- Conventional commits (checked by the commit-msg hook). Never use `--no-verify`.
- Tests are not optional: new behaviour needs unit tests, UI flows need a Playwright test. Fix failures, don't weaken tests.
- Ask before adding a third-party dependency; record it in an ADR.
- Never commit secrets; `.env` stays local, `.env.example` is the template.
