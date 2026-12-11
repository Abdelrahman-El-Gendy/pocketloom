# 0012. In-browser simulator, ZIP export, capability wizard and the iOS host

Status: Accepted (Phase 1 close-out)

**Decision.**

- **Simulator** (`packages/simulator`, pure: depends only on `ppm` and `expression`). A state machine over the project: `createSim`, `dispatch(nodeId, event)`, `back`, `selectTab`, `answerPrompt`, `liveVars`. It runs actions with the same semantics as generated code (setState type-checked, navigate with evaluated args, goBack, requestPermission raising a dialog that blocks input until answered, tab bar rules) and logs problems instead of throwing. The editor's **Run** view renders the current screen with the web renderer in run mode (`onEvent`), a tab bar footer, a state/permission/log side panel, and restarts when the design changes. Nothing is saved.
- **ZIP export.** A dependency-free ZIP writer (`codegen-core/zip.ts`: stored entries, CRC-32, fixed timestamps so output is deterministic, path-traversal refused). The editor's **Export ZIP** downloads the generated Gradle project. Verified with `unzip -t` in Playwright.
- **Capabilities.** `packages/ppm/src/capabilities.ts` is the one table of what each capability adds (Android permissions, iOS Info.plist key, whether a reason is mandatory, whether it can be asked at runtime); codegen, lint and the editor read it. New command `setCapabilityReason`. New lint warning `capability-never-requested`; `missing-permission-reason` now follows the table. The **Access** tab is a wizard: enable, explain why (with a prompt preview), pick where to ask (adds a `requestPermission` action to the selected component).
- **iOS host in generated projects.** Exported projects now include `iosApp/` (xcodegen `project.yml`, SwiftUI shell, usage-description strings taken from the capability reasons, `remote-notification` background mode for push) and `IosPermissions.kt`, which implements "Ask for permission" with AVFoundation, CoreLocation and UserNotifications. Verified by building the exported project with Xcode and running it on an iPhone 17 simulator.
- **Companion preview** now evaluates bindings (a Kotlin port of the expression language, `Expr.kt`), runs setState / navigate with args / requestPermission (a simulated dialog, since a preview app must not claim to have asked the OS on the design's behalf), keeps state across live edits, and draws the tab bar.

**Dependencies.** None added.

**Known gaps.** Tab icons are placeholders. The simulator and companion do not run TextField/Switch input into state (those components are not bound to variables yet). No mock data sources. Push on a real device needs an Apple developer account and APNs setup. CI jobs for the generated Android and iOS builds exist but have never run (no remote).
