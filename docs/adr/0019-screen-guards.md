# 0019. Screen guards

Status: Accepted

**Context.** Phase 2 adds guards: a screen that only opens when something is true (signed in, onboarding done), and sends people somewhere else otherwise.

**Decision.**

- A screen has an optional `guard: { when, redirectTo }`. `when` is an expression in the same bare form as an action value (`$state.signedIn`) and must be boolean. `redirectTo` is a screen id.
- A guard is checked **on arrival only**: a navigate action, a tab or menu select, and the start screen at launch. It is not re-checked while the screen is showing, so changing the flag on a guarded screen does not move anyone. Deep links (S2.4) will use the same check.
- While the condition is false, arrival moves to the redirect. The redirect can itself be guarded; chains stop after 8 hops. A redirect carries no route parameters, so lint rejects a redirect screen that needs them.
- On navigate the redirect is pushed in place of the target and the stack beneath is kept. On a tab select the stack restarts at the redirect.
- A condition that cannot be evaluated, or is not boolean, lets people through and is logged: failing closed would lock the app with no way to fix it from the phone, and lint reports it as an error in the editor.
- Commands: `setGuard` (set or clear), refusing an empty condition and a missing, same or modal redirect. Deleting the redirect screen drops guards that used it. A guard's redirect screen cannot be turned into a modal.
- Lint: `guard-condition`, `guard-not-boolean`, `guard-missing-redirect`, `guard-redirect-needs-params`, `guard-redirect-modal`, `guard-loop`. A guard condition counts as a use of the variables it reads, and the redirect counts as an edge for reachability.
- Generated Compose gets a top-level `resolveGuards(route)` in `Navigation.kt`, built from the compiled conditions over `AppState`. Projects with no valid guard generate exactly the navigator they did before.
- The companion preview and the simulator follow the same rules. No new dependency.

**Consequences.** A guard is not a security boundary. It only decides which screen the app shows from state held on the phone; anything that must be protected belongs on the server. Role-based rules, a "deny with a message" option, guards on individual navigate actions and live re-checks are not covered.
