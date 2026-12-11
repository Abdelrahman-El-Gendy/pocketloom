# Pocketloom design system (exported)

Source: Claude Design project "Mobile app design system" (`9ebac974-cdae-441a-9b98-d2c1e76183eb`), `tokens/` folder, exported 2026-12-11.

| File                                 | Use                                                                                                                                                                                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/tokens/src/pocketloom.css` | Layer A tokens (editor chrome) and Layer B presets (canvas). Imported by the web app. The copy in `docs/design-system/pocketloom.css` is a reference snapshot. Values are unchanged from the design project; only whitespace was reformatted once by the linter, and both files are now excluded from Biome. |
| `user-theme.schema.json`             | Layer B: structure of the user-editable theme (Phase 1 Theme editor input).                                                                                                                                                                                                                                  |

## Rules from the design system

- **Two layers, never mixed.** Layer A (`--bg`, `--tx`, `--pri`, ...) styles the editor chrome. Layer B (`--u-*`, `[data-ut]`) styles only what is rendered on the canvas, simulator and exported code. The canvas renderer must not read Layer A tokens, except editor overlays (selection `--sel`, bezel `--bezel`, hover outline).
- Modes: `[data-theme="light|dark"]`, density: `[data-density="comfortable|compact"]` on `<html>`.
- Fonts: Cormorant Garamond (display), Lora (UI), JetBrains Mono (code), self-hosted via `@fontsource`.
- Selection and edges use the amber "thread" colour (`--sel`/`--thr`); primary actions use `--pri`.
- Never hard-code a colour, size, radius, shadow or font that a token carries.

## Not exported

`tokens/pocketloom.tokens.json` (the W3C source the CSS is generated from) and the bundled `*.dc.html` / `export/*.html` design files, which are self-unpacking bundles rather than readable sources. The `_ds/classical-*` readme in the project is the generic "Classical" system the typography was drawn from.
