# 0009. State variables, expression bindings and the agent workspace

Status: Accepted (Phase 1)

**Decision.**

- **State** is a project-level list of typed variables (`string | number | boolean`, with an initial value) edited through the `addVariable`, `updateVariable` and `removeVariable` commands. Names are fixed after creation (no rename), so references cannot silently drift; lint reports any dangling reference. Reserved Kotlin words are rejected because variables become fields of the generated `AppState` object.
- **Bindings.** A string prop whose value starts with `=` is an expression in the `expression` package's language (`=\`Hi ${$state.name}\``). `==`escapes a literal leading`=`. No schema change: props stay strings, so existing documents load unchanged.
- **Actions.** `setState.value` is always an expression, type-checked against the target variable.
- **Codegen.** Expressions compile to Kotlin: numbers are `Double`, printed through a generated `fmt` helper so `3` prints as `3` on both web and device; string concatenation and templates go through `fmt`; functions map to `uppercase`, `lowercase`, `length`, `minOf`, `maxOf`, `isEmpty`. Invalid input degrades to a typed zero value, never to broken Kotlin, and all user strings are escaped.
- **Preview.** The web canvas shows bound text for the variables' initial values (design time). Live interaction arrives with the in-browser simulator.

**Dependencies.** `flow-lint`, `codegen-compose` and `renderer-web` may now import `expression` (pure, dependency-free); `.dependency-cruiser.cjs` is updated. No third-party dependency was added.

**Agent workspace.** `.claude/` holds project rules (`CLAUDE.md`), permissions, hooks (guard dangerous Bash, protect generated files, format on edit), four subagents and four skills. Hook scripts are tested (`.claude/hooks/guard-bash.test.sh`). The guard strips heredoc bodies and quoted strings before matching so documentation text cannot trigger it.

**Known gap.** The companion app shows `=…` text unevaluated until its interpreter learns the expression language.
