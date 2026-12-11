# 0010. QR pairing, camera dependencies and Kotlin linting

Status: Accepted (Phase 0 close-out)

**Decision.**

- **Pairing link.** The server returns `pairUrl` with every preview session: `pocketloom://pair?s=<percent-encoded server URL>&c=<6-char code>`. The editor renders it as a QR code; the companion app also accepts it as a deep link (Android intent filter, iOS URL scheme), so a scanned code, a tapped link and typed fields share one parser (`Pairing.kt`, unit-tested). The server address in the link is `PUBLIC_API_URL`, defaulting to `http://localhost:<PORT>`. A real handset needs the machine's LAN address there; emulators and simulators can override the server field.
- **Scanner.** Android uses CameraX (`MlKitAnalyzer`) with ML Kit barcode scanning limited to QR. iOS uses AVFoundation's metadata output (system framework). Both ask for the camera only when the user taps "Scan QR code" and degrade to typing the code when permission is denied or no camera exists (the iOS simulator has none).
- **Linting.** The companion uses the ktlint Gradle plugin (`./gradlew ktlintCheck`, run in the `companion` CI job). `apps/companion/.editorconfig` allows PascalCase `@Composable` functions and wildcard Compose imports.
- **Scaffolding.** `pnpm new:package <name>` and `pnpm new:component-spec <Name> [--container]` (in `tooling/`, unit-tested with `pnpm test:tooling`) create a package skeleton or register a component in the schema, spec table and palette.

**New dependencies (approved).** Web: `qrcode` (+ `@types/qrcode`). Android: `androidx.camera` camera2, lifecycle, view (1.7.0) and `com.google.mlkit:barcode-scanning` (17.3.0, bundled model, no Play-services download). Build: `org.jlleitschuh.gradle.ktlint` 15.0.1. iOS adds none.

**Verification.** zbar decodes the editor's rendered QR back to the exact `pairUrl` (Playwright test). The deep link was exercised on the Android emulator and iOS simulator. On Android the camera permission prompt, denial path and live preview were exercised; no real QR was shown to a camera.
