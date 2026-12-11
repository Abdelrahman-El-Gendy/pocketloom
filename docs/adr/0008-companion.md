# 0008. Companion app interprets PPM JSON defensively

Status: Accepted (Phase 0)

**Decision.** The Kotlin interpreter (`apps/companion/shared`) parses the PPM with kotlinx.serialization's JSON tree, ignores unknown node types and props (rendering a `[Type]` placeholder), and replaces its document from each relay message (`snapshot`/`patch` both carry the full document). Applying raw JSON Patch ops client-side is deferred.

**Dev-only transport settings.** Cleartext `ws://` is allowed (Android `usesCleartextTraffic`, iOS `NSAllowsLocalNetworking`); remove both for production. The Android emulator reaches the host at `10.0.2.2`.
