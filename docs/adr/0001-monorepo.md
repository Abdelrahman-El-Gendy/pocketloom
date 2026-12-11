# 0001. Monorepo with pnpm workspaces and Turborepo

Status: Accepted (Phase 0)

**Context.** The schema, commands, codegen and renderer must be shared by browser, server and tests.

**Decision.** One TypeScript monorepo: pnpm workspaces for linking, Turborepo for cached `typecheck`/`test`/`build`/`e2e`. Internal packages export TypeScript source directly (`exports: ./src/index.ts`), so there is no build step between packages.

**Consequences.** Fast inner loop; packages are not publishable as-is (fine, they are private). `pnpm` 12 blocks dependency build scripts by default, so `allowBuilds` in `pnpm-workspace.yaml` lists the few that need them (esbuild, swc, lefthook).
