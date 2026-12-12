# 0016. Native Liquid Glass tab bar on iOS

Status: Accepted

**Context.** The handset preview draws the project's tab bar with Compose Material, so on iOS it looks like Android. Liquid Glass (iOS 26) exists only as SwiftUI/UIKit API; Compose cannot draw it.

**Decision.**

- The shared module declares `NativeTabBar` as `expect/actual`. Android and JVM draw nothing and report `nativeTabBarAvailable() == false`, so the existing Material bar stays. On iOS the actual embeds a native controller with `UIKitViewController`.
- The Swift host implements two small Kotlin interfaces, `GlassTabBarHost` and `GlassTabBarView`, and passes the host to `MainViewController(glassTabBars:)`. The view is a SwiftUI capsule: `glassEffect(.regular.interactive())` on iOS 26 and later, an `ultraThinMaterial` capsule before that (the deployment target stays iOS 16).
- The bar floats over the content, which leaves room for it at the end of its scroll. It takes the project's titles and icon names (mapped to SF Symbols) and its primary colour as the tint. Layer B still comes from the project, not from the chrome.
- `-openPreview 1` joins `-serverUrl` and `-code` as a launch argument, so scripted iOS runs can reach the preview without a tap.
- No new dependency.

- **Generated apps.** For a project with tabs, the generator also emits `GlassTabBar.swift` (the same SwiftUI bar), `GlassTabBar.kt` in `iosMain` (the host interfaces and `installGlassTabBar`) and a `MainViewController(glassTabBars:)`. `Navigation.kt` gets a nullable `nativeTabBar` hook instead of `expect/actual`; the iOS entry point sets it and Android leaves it null, so Android keeps `NavigationBar`. The bar is padded by the navigation-bar inset so SwiftUI does not clip the capsule against the home indicator. Projects without tabs generate exactly what they did before.

**Consequences.** Icon names outside the small SF Symbol map show a plain circle. In generated apps the content is padded above the bar rather than scrolling under it, so the glass sits over the page background, not over content.
