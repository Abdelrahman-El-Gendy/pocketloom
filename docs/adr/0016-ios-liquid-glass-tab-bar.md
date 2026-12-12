# 0016. Native Liquid Glass tab bar on iOS

Status: Accepted

**Context.** The handset preview draws the project's tab bar with Compose Material, so on iOS it looks like Android. Liquid Glass (iOS 26) exists only as SwiftUI/UIKit API; Compose cannot draw it.

**Decision.**

- The shared module declares `NativeTabBar` as `expect/actual`. Android and JVM draw nothing and report `nativeTabBarAvailable() == false`, so the existing Material bar stays. On iOS the actual embeds a native controller with `UIKitViewController`.
- The Swift host implements two small Kotlin interfaces, `GlassTabBarHost` and `GlassTabBarView`, and passes the host to `MainViewController(glassTabBars:)`. The view is a SwiftUI capsule: `glassEffect(.regular.interactive())` on iOS 26 and later, an `ultraThinMaterial` capsule before that (the deployment target stays iOS 16).
- The bar floats over the content, which leaves room for it at the end of its scroll. It takes the project's titles and icon names (mapped to SF Symbols) and its primary colour as the tint. Layer B still comes from the project, not from the chrome.
- `-openPreview 1` joins `-serverUrl` and `-code` as a launch argument, so scripted iOS runs can reach the preview without a tap.
- No new dependency.

**Consequences.** Only the companion's preview bar is native. The generated app's own tab bar is still Compose Material on iOS; giving it the same treatment means generating the Swift host as well, which is not done. Icon names outside the small SF Symbol map show a plain circle.
