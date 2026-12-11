# 0013. Handset app follows the Claude Design screens

Status: Accepted

**Context.** The companion app used stock Material 3 and had two screens, while the Claude Design project defines 14 handset screens (iOS and Android, light and dark) with Pocketloom's own palette, fonts and outlined controls. See `docs/design-inventory/README.md`.

**Decision.**

- The reference is the exported bundle `Pocketloom-Figma-Export-v2.html`. Its 56 frames are stored as PNGs in `docs/design-inventory/frames/` and the phone component source in `docs/design-inventory/source/`. Both are reference material, not build inputs.
- The chrome uses one `PlTheme` (light and dark palettes copied from the design's `data-pl` variables). The user's app preview stays Layer B and renders from the project's own theme.
- Fonts (Cormorant Garamond 400/600, Lora 400/600/italic, JetBrains Mono 400/500, all OFL) are bundled as TTF in `composeResources/font`. They were converted once from the `@fontsource` woff2 files already used by the web editor, because Android cannot load woff2.
- Icons are the Lucide paths from the design, drawn as `ImageVector`s from path strings. No icon library.
- **Dependency:** the first-party Compose Multiplatform resources artifact (`compose.components.resources`) to load the bundled fonts on Android and iOS. It ships with the Compose plugin already in use.
- Screens with no backend yet (projects list needs a session cookie, review threads, export history) run on sample data behind repository interfaces, marked in code, so a real implementation can replace them.

**Consequences.** The handset app now looks like the design. Review, export history and sign-in are visual only until the server grows those features (Phase 2).
