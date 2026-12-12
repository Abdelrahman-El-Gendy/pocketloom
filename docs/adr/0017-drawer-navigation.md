# 0017. Drawer navigation

Status: Accepted

**Context.** Phase 2 adds drawer and modal navigators, deep links and guards. Tabs already run through the model, lint, simulator, generator and companion, so a drawer can follow the same path.

**Decision.**

- `navigation.type` gains `drawer`. A drawer shows the same `navigation.tabs` list as its destinations (label, icon, order), so no second list and no migration: older documents are unchanged.
- The rule is the one tabs use: at least two destinations, and the menu is available only while a destination screen is on top. Pushed screens (details) cover the window. Fewer than two destinations is a lint warning (`drawer-too-few`) and falls back to a plain stack.
- The simulator keeps `drawerOpen` in its state. Choosing an item closes the menu and restarts the stack there, like a tab. Back closes an open menu before it pops a screen.
- Generated Compose wraps destination screens in `ModalNavigationDrawer` with `NavigationDrawerItem`s and a `Menu` button at the top end; swiping from the edge works too. The iOS glass tab bar is only for tabs.
- The companion preview renders the same menu.
- No new dependency.

**Consequences.** The menu button is a plain text button at the top end of the screen, not part of the user's own app bar. A real hamburger in the user's top bar needs a way to bind a component to "open menu", which is a later action type. Modal presentation, deep links and guards are separate steps.
