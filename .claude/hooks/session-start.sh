#!/usr/bin/env bash
# Prints a short orientation at session start (stdout is added to the model's context).
cd "$CLAUDE_PROJECT_DIR" || exit 0
echo "Pocketloom: read CLAUDE.md first. Branch: $(git branch --show-current 2>/dev/null)."
echo "Uncommitted files: $(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')."
if lsof -nP -iTCP:8082 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "API server is listening on :8082."
else
  echo "API server is NOT running on :8082 (start: cd apps/server && PORT=8082 pnpm start). Port 8081 belongs to an unrelated process."
fi
exit 0
