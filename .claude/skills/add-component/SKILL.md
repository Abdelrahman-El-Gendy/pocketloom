---

name: add-component
description: Add a new component type to Pocketloom end to end (schema enum, spec, palette, web renderer, Compose codegen, tests). Use when a new building block is needed in the palette.
---

# Add a component

1. `packages/ppm/src/schema.ts`: add the name to `NodeType`.
2. `packages/component-specs/src/index.ts`: add its spec (props with defaults and controls, events, a11y role, `container`, Compose fn and imports) and put it in exactly one `paletteGroups` group. Spec tests enforce one group per type and schema-valid `createNode` output.
3. `packages/renderer-web/src/index.tsx`: add a `case` in `NodeView`. Use `--ppm-*` theme variables with fallbacks, never chrome tokens. Keep `{...common}` (selection, drag) on the root element. Render string props through `displayText` so `=expression` bindings show their initial-state value.
4. `packages/codegen-compose/src/index.ts`: add a `case` in `node()`. Route every user string through `stringProp(...)` or `kotlinString(...)`. Container children go through `kids()`.
5. Tests: renderer test, codegen assertion (and a snapshot if layout matters), `dnd` behaviour if it is a container.
6. Run `/verify`, including the Gradle sample build, because generated code must compile.
