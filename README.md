# Pocketloom

Browser-based visual builder for mobile apps: design screens in device frames, preview on a handset, and export Compose Multiplatform code. See [docs/DESIGN.md](docs/DESIGN.md) and [docs/architecture.md](docs/architecture.md).

## Prerequisites

Node 26 LTS (`.nvmrc`), pnpm 12, JDK 21, PostgreSQL 16, Redis 7 (or Docker for `docker compose up`). For the companion app: Android SDK (platform 37) with an emulator, and Xcode plus `brew install xcodegen` for iOS.

## Run it

```bash
pnpm install
brew services start postgresql@16 redis        # or: docker compose up -d
createdb pocketloom                            # role/password pocketloom, see apps/server/.env.example
cp apps/server/.env.example apps/server/.env

pnpm --filter @pocketloom/server start         # API on :8081 (PORT=8082 if 8081 is taken)
pnpm --filter @pocketloom/web dev              # editor on :5173 (VITE_API_URL to point at the API)
```

The editor works without the server (local Fitly demo). Sign in (dev magic link), **Save to cloud**, then **Preview on device** for a session code.

## Companion app (handset preview)

```bash
cd apps/companion
# Android emulator (reaches the host at 10.0.2.2)
./gradlew :androidApp:assembleDebug
adb install -r androidApp/build/outputs/apk/debug/androidApp-debug.apk
adb shell am start -n dev.pocketloom.companion/.MainActivity -e serverUrl http://10.0.2.2:8081 -e code ABC234

# iOS simulator
cd iosApp && xcodegen generate
xcodebuild -project iosApp.xcodeproj -scheme iosApp -sdk iphonesimulator -destination 'id=<SIM_UDID>' -derivedDataPath build ARCHS=arm64 ONLY_ACTIVE_ARCH=YES build
xcrun simctl install <SIM_UDID> build/Build/Products/Debug-iphonesimulator/iosApp.app
xcrun simctl launch <SIM_UDID> dev.pocketloom.companion -serverUrl http://localhost:8081 -code ABC234
```

Omit the extras/arguments to type the server and code in the app instead.

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm boundaries && pnpm test   # unit, property, golden, server integration
E2E_API_URL=http://localhost:8081 pnpm --filter @pocketloom/web e2e   # browser E2E (cloud flow needs the API)
cd apps/companion && ./gradlew :shared:jvmTest                # interpreter tests
pnpm sample /tmp/fitly                                        # write the generated Compose project
```

Server tests need the `pocketloom_test` database and Redis db 5.

## Extending

- **Add a component spec:** add an entry to `packages/component-specs/src/index.ts` and the node type to `NodeType` in `packages/ppm/src/schema.ts`. The inspector picks up the props automatically; add a render case in `renderer-web` and an emitter case in `codegen-compose` (the exhaustive `switch` makes the compiler point at both).
- **Add a command:** add a variant to `Command` and a `case` in `mutate` in `packages/ppm-commands/src/commands.ts`. Undo comes for free; add a unit test and include it in the property-test generator.
- **Add a codegen target:** implement `CodegenTarget` (`packages/codegen-core`), mirror `codegen-compose`, and add golden snapshot tests plus the determinism / no-secrets checks.
