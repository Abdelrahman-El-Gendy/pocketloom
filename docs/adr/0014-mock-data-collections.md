# 0014. Mock data as collections that a List repeats

Status: Accepted

**Context.** Phase 1 promises state, actions and mock data. Lists in real apps show rows of data, and a builder with only hand-placed children cannot show that. REST data sources come in Phase 2, so the model has to let a later source replace sample rows without changing screens.

**Decision.**

- A project has `collections`: a named table with typed fields (`string`, `number`, `boolean`) and rows entered in the editor. Names follow the variable rules (identifier, not a Kotlin keyword). The reserved-word set is duplicated in `ppm` because `ppm` and `expression` may not depend on each other; a codegen test asserts the two stay equal.
- A `List` has a `source` prop naming a collection. Its **first child is the row template**, repeated once per row. Without a source the list behaves as before.
- Inside the template `$item.<field>` reads the row. It is the same binding syntax as `$state` and `$route`. Outside a template it is an error, and flow-lint says so.
- Editing goes through three invertible commands (`addCollection`, `updateCollection`, `removeCollection`). Renaming rewrites the Lists that read the collection; removing clears their source. Rows always follow the declared fields.
- Codegen emits `MockData.kt` (a data class per collection and the sample rows) and `LazyColumn { items(MockData.<name>) { item -> … } }`. Replacing `MockData` with a repository is the intended path to real data. Generated code stays free of Pocketloom dependencies.
- The web renderer and simulator pass the row to events, so a tapped row can navigate with `$item.id`. The companion app parses `collections` and does the same.
- In the editor only the first rendered row is selectable, because the other rows are the same node. An empty collection draws one sample row on the canvas so the template stays editable.

**Consequences.** No new third-party dependency. Documents saved earlier have no `collections`; the editor now runs `migrate` on load so the schema default applies. Rows are flat scalars: no relations, no nested lists, no per-row ids. Those wait for the REST data sources.
