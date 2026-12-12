# 0021. Deep links

Status: Accepted

**Context.** Phase 2 adds deep links: a URL such as `fitly://open/workout/3` opens a specific screen with its route parameters, in the simulator and in generated Android and iOS apps.

**Decision.**

- `navigation.links?: { scheme, hosts }`. Absent means links are off and generated output is unchanged. An empty `hosts` accepts any host.
- **Custom scheme only.** https App Links and Universal Links need a file on a domain the author controls to prove ownership, so they are left out and documented as a follow-up.
- **The route is the link path.** `/workout/:id` answers to `fitly://open/workout/3`. `matchLink` in `packages/ppm` is the reference: scheme and host compare case-insensitively, segments are URL-decoded (a bad escape means no match), query and fragment are ignored, a trailing slash is ignored. Written-out segments beat `:params`; ties go to the screen declared first.
- **Landing.** The target runs through the guards from ADR 0019 first. A resulting tab or menu destination is selected (its back stack restarts); the start screen stands alone; any other screen is pushed over the start screen, so Back goes home. A redirect drops route parameters. A link that matches nothing is ignored and logged.
- **The scheme and hosts are validated in the schema**, not only in the command, because they are written into `AndroidManifest.xml` and `Info.plist`. A scheme is 2 to 32 lowercase letters, digits, `+`, `-` or `.`, starting with a letter, and may not be one the system owns (`http`, `https`, `file`, `javascript`, `data`, `intent`, `content`, `tel`, `sms`, `mailto` and similar). A host is plain lowercase DNS-style labels.
- Command `setLinks` (set or clear, undoable). Lint `link-ambiguous` warns when two routes have the same shape (`/a/:x` and `/a/:y`); identical routes are already a duplicate-route error.
- Generated Compose: when links are on, a `Links` holder and a generated matcher with the routes baked in, `Navigator.handleLink`, a `LaunchedEffect` in `App()` that consumes a pending link, an Android `VIEW`/`BROWSABLE` intent filter with `singleTask` and `onNewIntent`, iOS `CFBundleURLTypes` and `.onOpenURL`.
- Editor: a Deep links section in the Flow panel (scheme, hosts, a copyable link per screen) and an Open link box in the Run view. The companion preview ignores links: it is opened by pairing code.
- No new dependency, endpoint or secret.

**Consequences.** Anything on the phone can send the app a link, so a link is untrusted input: it can only open a screen the document declares, parameters are plain strings, and guards still apply. A guard is still not a security boundary (ADR 0019). Query parameters, an "open URL" action, links from push notifications and https links are not covered.
