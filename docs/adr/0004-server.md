# 0004. Fastify and Drizzle on PostgreSQL, Redis for the preview relay

Status: Accepted (Phase 0)

**Decision.** Server: Fastify 5 (small, fast, plugin ecosystem; NestJS adds structure Phase 0 does not need). DB: Drizzle ORM + node-postgres, JSONB project snapshots, generated SQL migrations applied at boot. Redis holds short-lived preview session codes (10-minute TTL) and pub/sub for broadcasting patches, so more than one server instance works.

**Security basics in place.** Zod-validated env, input validation on every route, rate limits, CORS allowlist, HttpOnly SameSite=Lax session cookie plus an Origin check on mutating requests, single-use hashed magic-link tokens, JSON Patch applier rejecting prototype-pollution paths, owner-scoped queries.

**Known gaps.** The app role also owns the dev database (so it can migrate); production should split a migration role from a least-privilege runtime role. Docker is not installed on the dev machine, so integration tests use the local Postgres/Redis instead of Testcontainers; CI uses service containers.
