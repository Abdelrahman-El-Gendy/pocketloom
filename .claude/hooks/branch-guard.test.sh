#!/usr/bin/env bash
# Self-test for branch-guard.sh and after-commit.sh: exits non-zero if any case is wrong.
here=$(cd "$(dirname "$0")" && pwd)
fail=0
repo=$(mktemp -d)
git -C "$repo" init -q -b main
git -C "$repo" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
json() { printf '{"tool_input":{"command":%s}}' "$(printf '%s' "$1" | jq -Rs .)"; }
guard() { json "$1" | CLAUDE_PROJECT_DIR="$repo" "$here/branch-guard.sh" >/dev/null 2>&1; }
after() { json "$1" | CLAUDE_PROJECT_DIR="$repo" "$here/after-commit.sh" 2>/dev/null; }

guard 'git commit -m x'; [ $? -eq 2 ] || { echo "FAIL: commit on main should be blocked"; fail=1; }
guard 'git status'; [ $? -eq 0 ] || { echo "FAIL: non-commit on main should pass"; fail=1; }
[ -z "$(after 'git commit -m x')" ] || { echo "FAIL: no reminder expected on main"; fail=1; }

git -C "$repo" switch -q -c dev
guard 'git commit -m x'; [ $? -eq 0 ] || { echo "FAIL: commit on dev should pass"; fail=1; }
after 'git commit -m x' | jq -e '.hookSpecificOutput.additionalContext | test("git push origin dev")' >/dev/null || { echo "FAIL: reminder expected on dev"; fail=1; }
[ -z "$(after 'git status')" ] || { echo "FAIL: no reminder for non-commit"; fail=1; }

rm -rf "$repo"
[ $fail -eq 0 ] && echo "branch hooks: all cases pass"
exit $fail
