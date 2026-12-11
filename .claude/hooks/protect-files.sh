#!/usr/bin/env bash
# PreToolUse(Edit|Write): keep generated or sacred files out of hand edits.
f=$(jq -r '.tool_input.file_path // ""')
deny() { echo "Blocked: $1" >&2; exit 2; }
case "$f" in
  */pnpm-lock.yaml) deny "pnpm-lock.yaml is managed by pnpm; run pnpm install instead." ;;
  */apps/server/.env) deny "real .env is local-only; edit .env.example." ;;
  */apps/server/drizzle/*.sql) [ -e "$f" ] && deny "applied migrations are immutable; generate a new one with drizzle-kit." ;;
  */packages/tokens/src/pocketloom.css) deny "exported design-system tokens; re-export from the design project instead of hand-editing (see docs/design-system/README.md)." ;;
esac
exit 0
