# Pocketloom architecture

## Package graph

```mermaid
graph TD
  ppm[ppm: Zod schema, ids, migrations, fixtures]
  cmds[ppm-commands]
  expr[expression]
  lint[flow-lint]
  specs[component-specs]
  core[codegen-core]
  compose[codegen-compose]
  tokens[tokens]
  renderer[renderer-web]
  ui[ui]
  web[[apps/web]]
  server[[apps/server]]
  companion[[apps/companion KMP]]

  cmds --> ppm
  lint --> ppm
  specs --> ppm
  core --> ppm
  core --> specs
  compose --> core
  compose --> specs
  compose --> ppm
  renderer --> ppm
  renderer --> specs
  renderer --> tokens
  ui --> tokens
  web --> cmds & lint & renderer & ui & compose & core & specs & ppm & tokens
  server --> ppm
  companion -. "PPM JSON over WebSocket" .-> server
```

`expression` has no dependencies yet (it will gain a `ppm` dependency when bindings are type-checked against project state).

## Data flow

```
edit (inspector, canvas)
  -> Command                         packages/ppm-commands
  -> apply(doc, cmd) = {doc, inverse, patch}
  -> Zustand store (apps/web)        history for undo/redo
        |-> renderer-web             canvas re-renders from the new doc
        |-> codegen-compose          Code drawer regenerates files
        '-> SyncEngine               queues the JSON Patch, debounced PATCH /v1/projects/:id
                                      |
                                      v
                          server validates (applyPatch + Zod), stores rev+1
                                      |
                                      '-> Redis pub/sub -> WebSocket rooms -> companion app
```

## Rules (enforced by `pnpm boundaries`, see `.dependency-cruiser.cjs`)

- `ppm` and `expression` depend on nothing. `ppm-commands`, `flow-lint`, `component-specs` depend on `ppm` only.
- `codegen-*` depend on `ppm`, `component-specs` (and `codegen-core` for targets).
- `renderer-web` depends on `ppm`, `component-specs`, `tokens`. `ui` depends on `tokens`.
- Packages never import from `apps/*`. No React, Radix or DOM packages in the pure packages.
- Every edit goes through a command. Generated code is deterministic and has no Pocketloom runtime dependency.

## Ports

Web 5173, server 8081, Postgres 5432, Redis 6379. If 8081 is taken locally, start the server with `PORT=8082` and point the web app at it with `VITE_API_URL`; the companion app accepts a server URL at launch (see README).

## ADR index

| #                                                 | Decision                            |
| ------------------------------------------------- | ----------------------------------- |
| [0001](adr/0001-monorepo.md)                      | pnpm + Turborepo monorepo           |
| [0002](adr/0002-ppm-zod.md)                       | Zod is the PPM source of truth      |
| [0003](adr/0003-commands.md)                      | Invertible commands                 |
| [0004](adr/0004-server.md)                        | Fastify, Drizzle, Postgres, Redis   |
| [0005](adr/0005-codegen.md)                       | Deterministic emitters              |
| [0006](adr/0006-gradle-layout.md)                 | AGP 9 layout, versions              |
| [0007](adr/0007-dependencies.md)                  | Extra dependencies                  |
| [0008](adr/0008-companion.md)                     | Companion interpreter               |
| [0009](adr/0009-state-and-bindings.md)            | State, bindings, agent workspace    |
| [0010](adr/0010-qr-pairing-and-lint.md)           | QR pairing, camera deps, ktlint     |
| [0011](adr/0011-flow-builder.md)                  | Flow builder, tabs, route params    |
| [0012](adr/0012-simulator-export-capabilities.md) | Simulator, ZIP export, capabilities |
| [0013](adr/0013-handset-design-port.md)           | Handset app follows the design      |
| [0014](adr/0014-mock-data-collections.md)         | Mock data as collections            |
| [0015](adr/0015-simulator-device-panel.md)        | Simulator device panel              |
| [0016](adr/0016-ios-liquid-glass-tab-bar.md)      | iOS Liquid Glass tab bar            |
| [0017](adr/0017-drawer-navigation.md)             | Drawer navigation                   |
| [0018](adr/0018-modal-screens.md)                 | Modal screens                       |
| [0019](adr/0019-screen-guards.md)                 | Screen guards                       |
| [0020](adr/0020-ci-cd-sonar-coverage-delivery.md) | Sonar, coverage and delivery        |
| [0021](adr/0021-deep-links.md)                    | Deep links                          |
| [0022](adr/0022-rest-data-sources.md)             | REST data sources                   |
| [0023](adr/0023-forms-and-validation.md)          | Forms and validation                |
