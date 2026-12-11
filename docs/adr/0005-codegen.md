# 0005. Deterministic AST-free emitters for codegen

Status: Accepted (Phase 0)

**Decision.** `codegen-core` validates and normalises, then a `CodegenTarget` emits a virtual file system (sorted, trailing whitespace stripped). `codegen-compose` emits Compose Multiplatform. Names derive from user-facing names, never IDs. Strings are escaped for Kotlin. Output has no Pocketloom runtime dependency and no secrets.

**Deviation from the brief.** Emitters build text directly rather than via a full Kotlin AST; golden snapshot tests lock the output. Introduce an AST layer when a second target arrives.
