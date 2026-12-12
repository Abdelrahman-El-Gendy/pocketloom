#!/usr/bin/env bash
# PostToolUse(Bash): after a commit on `dev`, remind Claude of the shipping rule. It never pushes: pushing is the user's step.
cmd=$(jq -r '.tool_input.command // ""')
case "$cmd" in *"git commit"*) ;; *) exit 0 ;; esac
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ "$(git branch --show-current 2>/dev/null)" = "dev" ] || exit 0
msg="Committed on dev. When the feature, phase or sub-phase is finished, tell the user to run 'git push origin dev' (or /ship). GitHub then opens the pull request into main and merges it after CI passes. Do not push yourself: git push is denied here."
jq -n --arg m "$msg" '{hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:$m}}'
exit 0
