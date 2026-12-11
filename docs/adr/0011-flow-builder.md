# 0011. Flow builder: navigation type, tabs and route parameters

Status: Accepted (Phase 1)

**Decision.**

- **Model.** No new document sections: `navigation` already held `type` (`stack` | `tabs`), `startScreen`, `edges` and `tabs`. The only schema change is an optional `args` map on the `navigate` action (`{ paramName: expression }`), so existing documents load unchanged.
- **Commands** (all invertible, in `ppm-commands`): `updateScreen` (name, route), `setStartScreen`, `setNavigationType`, `setTabs`; `removeScreen` now also removes the screen's tab, reassigns the start screen, and refuses to delete the last screen. Routes are validated (`/a/:id`) and unique.
- **Route parameters.** A route such as `/workout/:id` declares a parameter; every `navigate` to it passes `args.id` as an expression, and the target screen reads it as `$route.id` (always a string). The expression parser maps `$route.x` onto the state node under the name `route.x`; no state variable can contain a dot, so the namespaces cannot collide. `routeVars(route)` supplies the pseudo variables for checking and design-time previews (empty string).
- **Codegen (Compose).** `Navigator` keeps a stack of entries (route pattern + args); `navigator.arg("id")` reads the current args. With `type = tabs` and at least two tabs, `Navigation.kt` wraps the screens in a `Scaffold` with a `NavigationBar`; the bar shows only while a tab screen is on top, and selecting a tab resets the back stack to it. Tab icons are placeholders (`•`), like the `Icon` component.
- **Lint.** New rules: `missing-route-param`, `unknown-route-arg` (warnings); arg expressions are type-checked (`action-expression`); errors for `tab-needs-params`, `start-needs-params`, `dangling-tab`, `missing-start-screen`; warning `tabs-too-few`.
- **Editor.** A Design / Flow switch in the top bar. Flow shows each screen as a card, with arrows derived from `navigate` actions and `navigation.edges`, start and tab badges, and issue counts. The Flow tab edits name, route, start screen, tab membership, label, icon and order; Navigate actions in the Inspector show one input per route parameter.

**Dependencies.** None added. `flow-lint` and `renderer-web` already imported `expression`.

**Known gaps.** The companion app ignores `args` and does not draw a tab bar yet. Arrows are drawn from actions, not created by dragging between cards. Tab icons are placeholders. Deep links and guards are Phase 2.
