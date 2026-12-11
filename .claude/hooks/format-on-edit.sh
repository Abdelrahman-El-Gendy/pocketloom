#!/usr/bin/env bash
# PostToolUse(Edit|Write): format the touched file with Biome so diffs stay clean. Never blocks.
f=$(jq -r '.tool_input.file_path // ""')
case "$f" in
  *.ts|*.tsx|*.js|*.cjs|*.mjs|*.json|*.css)
    cd "$CLAUDE_PROJECT_DIR" 2>/dev/null || exit 0
    [ -f "$f" ] && pnpm exec biome check --write --no-errors-on-unmatched "$f" >/dev/null 2>&1
    ;;
esac
exit 0
