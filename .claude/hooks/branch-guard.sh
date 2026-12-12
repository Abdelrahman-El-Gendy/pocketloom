#!/usr/bin/env bash
# PreToolUse(Bash): commits go on `dev`, never straight to `main` (see docs/PHASES.md, "Shipping").
cmd=$(jq -r '.tool_input.command // ""')
case "$cmd" in *"git commit"*) ;; *) exit 0 ;; esac
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
branch=$(git branch --show-current 2>/dev/null)
if [ "$branch" = "main" ]; then
  echo "Commit on the dev branch, not main: run 'git switch dev' (create it with 'git switch -c dev' if it does not exist). GitHub merges dev into main after CI passes." >&2
  exit 2
fi
exit 0
