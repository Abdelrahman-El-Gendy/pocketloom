---

name: run-on-devices
description: Start the Pocketloom API and run the companion app on the Android emulator and iOS simulator with a live preview code. Use to demo or verify device preview.
---

# Run on devices

Prereqs: Postgres and Redis running (`brew services list`), `apps/server/.env` present. The API port is 8082: port 8081 is occupied by an unrelated process, which must never be killed.

1. API: `cd apps/server && PORT=8082 pnpm start` (in the background), then check `curl -s localhost:8082/health`.
2. Sign in via `POST /v1/auth/magic-link` (dev mode returns a token) then `POST /v1/auth/verify`; create or reuse a project with `POST /v1/projects`; create a preview with `POST /v1/preview/sessions` to get a 6-character `code`.
3. Android (only an emulator you started, never `emulator-5554`):
   - `cd apps/companion && ./gradlew :androidApp:installDebug`
   - `adb -s <serial> shell am force-stop dev.pocketloom.companion`, then `am start -S -n dev.pocketloom.companion/.MainActivity --es serverUrl http://10.0.2.2:8082 --es code <CODE>`
4. iOS: build `apps/companion/iosApp` with xcodebuild for an iPhone simulator, `xcrun simctl install`, then `xcrun simctl launch <udid> <bundle id> -serverUrl http://localhost:8082 -code <CODE>`.
5. Prove it: `adb exec-out screencap -p` / `xcrun simctl io <udid> screenshot`, then change the project with `PATCH /v1/projects/:id` (include `baseRev`) and confirm both screens update live.
6. Stop only the processes you started, by PID.
