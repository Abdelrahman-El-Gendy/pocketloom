# 0018. Modal screens

Status: Accepted

**Context.** Phase 2 adds modal navigation. Pushing a screen replaces what is on the phone; a sheet (filters, pickers, confirmations) should sit over the screen beneath it.

**Decision.**

- A screen has an optional `presentation`: `push` (the default, absent in older documents) or `modal`. It is a property of the screen, not of the navigate action, so every path to the screen presents it the same way.
- A modal is never the start screen and never a tab or menu destination; the commands refuse it and lint reports it for documents that arrive that way.
- The back stack is unchanged: a modal is an ordinary entry. Back, a `goBack` action or dismissing the sheet pops it.
- The simulator exposes `layers(doc, sim)`: the base screen (the entry beneath a modal) and the modal. The editor draws the modal inside the phone as a sheet over the base.
- Generated Compose uses `ModalBottomSheet` over the base screen. Each screen reads route parameters from its own entry (`Navigator.at`), so a base screen under a sheet keeps its own `$route` values. Projects with no modal generate the same navigator as before.
- The companion preview draws the same sheet. Its base screen currently reads route parameters from the top entry, so a parameterised base screen under a sheet sees empty values there.
- No new dependency. `ModalBottomSheet` is in Material 3, already used.

**Consequences.** Sheets are bottom sheets only. Full-screen modals, dialogs and a presentation per navigate action are not covered.
