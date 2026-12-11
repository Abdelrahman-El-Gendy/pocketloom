---

name: verify
description: Run the full Pocketloom quality gate (biome, boundaries, typecheck, unit tests, E2E, optional generated-code Gradle build) and report results. Use before committing or when asked to check that everything still works.
---

# Verify

1. Delegate to the `verifier` subagent, or run directly from the repo root:
   - `pnpm exec biome check --write .` then `pnpm exec biome check .`
   - `pnpm boundaries`
   - `pnpm exec turbo run typecheck test`
2. E2E needs the API: `curl -s localhost:8082/health` (start with `cd apps/server && PORT=8082 pnpm start` if it is down), then `cd apps/web && E2E_API_URL=http://localhost:8082 pnpm e2e`.
3. If codegen changed: `SAMPLE_STATE=1 pnpm sample .sample && cd .sample && ./gradlew --no-daemon -q :androidApp:assembleDebug :shared:compileKotlinIosSimulatorArm64`, and build BOTH targets (Android-only builds miss JVM-only APIs in shared code, e.g. `Math.abs`), and check that the APK in `.sample/androidApp/build/outputs/apk/debug/` has a fresh timestamp.
4. If a golden snapshot changed on purpose, review the diff (`git diff -- '*.snap'`) before running `vitest run -u`.

Report counts and every failure verbatim. A failing check is fixed at its cause, never skipped or loosened.
