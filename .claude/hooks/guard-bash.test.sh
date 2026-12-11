#!/usr/bin/env bash
# Self-test for guard-bash.sh: `.claude/hooks/guard-bash.test.sh` exits non-zero if any case is wrong.
here=$(cd "$(dirname "$0")" && pwd)
fail=0
run() { printf '{"tool_input":{"command":%s}}' "$(printf '%s' "$1" | jq -Rs .)" | "$here/guard-bash.sh" >/dev/null 2>&1; }
expect_block() { run "$1"; [ $? -eq 2 ] || { echo "FAIL (should block): $1"; fail=1; }; }
expect_allow() { run "$1"; [ $? -eq 0 ] || { echo "FAIL (should allow): $1"; fail=1; }; }

expect_block 'git commit --no-verify -m x'
expect_block 'git add . && git commit -n --no-verify -m x'
expect_block 'git push --force origin main'
expect_block 'git push -f'
expect_block 'git reset --hard HEAD~1'
expect_block 'git clean -fd'
expect_block 'kill $(lsof -ti :8081)'
expect_block 'lsof -ti:8081 | xargs kill'
expect_block 'pkill -f java 8081'
expect_block 'rm -rf ~'
expect_block 'rm -rf /'
expect_block 'cat apps/server/.env'
expect_block 'echo SECRET=1 > apps/server/.env'

expect_allow 'git status'
expect_allow 'git commit -m "docs: explain why we never use --no-verify"'
expect_allow 'git push origin feature'
expect_allow 'pnpm exec biome check .'
expect_allow 'rm -rf node_modules/.cache'
expect_allow 'cat apps/server/.env.example'
expect_allow 'kill 12345'
expect_allow "cat <<'EOF' > notes.md
never kill the process on 8081; do not use --no-verify; git push --force is banned
cat apps/server/.env
EOF"

[ $fail -eq 0 ] && echo "guard-bash: all cases pass"
exit $fail
