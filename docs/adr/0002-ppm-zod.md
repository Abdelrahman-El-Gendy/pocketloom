# 0002. Zod is the single source of truth for the PPM

Status: Accepted (Phase 0)

**Decision.** `packages/ppm` defines the Pocketloom Project Model as Zod schemas. TypeScript types and JSON Schema are derived (`z.infer`, `z.toJSONSchema`). The server validates every patched document with the same schema. `schemaVersion` plus forward-only migrations (v1 is the baseline).

**Consequences.** No parallel hand-written types. The Kotlin companion does not consume the schema; it parses defensively and ignores unknown fields (see ADR 0008).
