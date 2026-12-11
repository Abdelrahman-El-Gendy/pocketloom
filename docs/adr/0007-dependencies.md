# 0007. Dependencies added beyond the original list

Status: Accepted (Phase 0)

Recorded per the rules of engagement: `pg` (Drizzle driver), `ioredis`, `@fastify/{cookie,cors,rate-limit,websocket,swagger}`, `ws` (test client), `drizzle-kit`, `tsx`, `react-router-dom`, `@testing-library/*`, `jsdom`, `dependency-cruiser` + `@swc/core`, `@changesets/cli`, `lefthook`, `xcodegen` (brew, iOS project generation), `kotlinx-serialization-json`, `kotlinx-coroutines`, `ktor-client-*`.

**Why swc for dependency-cruiser.** dependency-cruiser cannot use the TypeScript 7.0 compiler API, so it cruised almost nothing until switched to its swc parser (`.dependency-cruiser.cjs`). Rules match workspace imports by package name because pnpm leaves them unresolved.
