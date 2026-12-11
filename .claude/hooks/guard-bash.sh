#!/usr/bin/env bash
# PreToolUse(Bash): block commands that bypass the repo's safety nets. Exit 2 = block, stderr goes to the model.
# Heredoc bodies (file contents being written) are stripped first, and each rule only matches a real
# invocation at the start of a shell command, so prose in docs or commit messages cannot trigger a block.
raw=$(jq -r '.tool_input.command // ""')
cmd=$(printf '%s\n' "$raw" | awk '
  skipping { if ($0 ~ "^[[:space:]]*" tag "[[:space:]]*$") skipping = 0; next }
  match($0, /<<-?[[:space:]]*["\x27]?[A-Za-z_][A-Za-z0-9_]*["\x27]?/) {
    t = substr($0, RSTART, RLENGTH); gsub(/<<-?[[:space:]]*["\x27]?|["\x27]/, "", t); tag = t; skipping = 1
    print substr($0, 1, RSTART - 1); next
  }
  { print }')
block() { echo "Blocked: $1" >&2; exit 2; }
# `unq` has quoted strings blanked, so a commit message that merely mentions a flag is not a violation.
unq=$(printf '%s\n' "$cmd" | sed -E "s/\"[^\"]*\"/\"\"/g; s/'[^']*'/''/g")
has() { printf '%s\n' "$cmd" | grep -Eq "$1"; }
hasq() { printf '%s\n' "$unq" | grep -Eq "$1"; }
START='(^|[;&|(]|&&)[[:space:]]*'

hasq "${START}git[[:space:]]+(commit|push|merge|rebase|cherry-pick)[^;&|]*--no-(verify|gpg-sign)" &&
  block "git hooks must not be bypassed (lefthook enforces lint, typecheck and conventional commits). Fix the underlying failure."
hasq "${START}git[[:space:]]+push[^;&|]*(--force|[[:space:]]-f([[:space:]]|\$))" &&
  block "force-push is not allowed from an agent session."
hasq "${START}git[[:space:]]+(reset[[:space:]]+--hard|clean[[:space:]]+-[a-z]*f|checkout[[:space:]]+--[[:space:]]+\.)" &&
  block "destructive git command; ask the user first."
{ hasq "${START}(kill|pkill|killall)[[:space:]]|xargs[[:space:]]+kill" && has '8081'; } &&
  block "port 8081 belongs to an unrelated process; run the API on 8082 instead."
has "${START}rm[[:space:]]+-[a-z]*r[a-z]*[[:space:]]+(/|~|\\\$HOME)([[:space:]]|\$)" &&
  block "refusing a recursive delete of a root or home path."
has ">[[:space:]]*[^[:space:]]*apps/server/\\.env([[:space:]]|\$)|${START}(cat|less|more|head|tail)[[:space:]]+[^;&|]*apps/server/\\.env([[:space:]]|\$)" &&
  block "do not read or overwrite the real .env; use .env.example."
exit 0
