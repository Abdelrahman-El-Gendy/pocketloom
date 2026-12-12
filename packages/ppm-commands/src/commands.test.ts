import { fitly, fitlyGuard, fitlyLinks, fitlyRest, Project } from "@pocketloom/ppm";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { apply, type Command, findNode, History } from "./commands";

type N = { id: string; children: N[] };
const allNodeIds = (d: Project) => {
  const ids: string[] = [];
  const walk = (n: { id: string; children: N[] }) => {
    ids.push(n.id);
    for (const c of n.children) walk(c);
  };
  for (const s of d.screens) walk(s.root);
  return ids;
};

const cmdArb = (doc: Project, step: number): fc.Arbitrary<Command> => {
  const ids = fc.constantFrom(...allNodeIds(doc));
  return fc.oneof(
    fc
      .tuple(ids, fc.string({ minLength: 1, maxLength: 8 }))
      .map(([nodeId, v]) => ({ type: "setProp", nodeId, key: "text", value: v }) as Command),
    fc
      .tuple(ids, fc.string({ minLength: 1, maxLength: 8 }))
      .map(([nodeId, name]) => ({ type: "renameNode", nodeId, name }) as Command),
    fc.tuple(ids, fc.uuid()).map(([parentId, u]) => {
      const screenId = findNode(doc, parentId)!.screen.id;
      return {
        type: "addNode",
        screenId,
        parentId,
        node: {
          id: `nd_${u}_${step}`,
          type: "Text",
          name: "T",
          props: {},
          events: {},
          children: [],
        },
      } as Command;
    }),
    fc
      .constantFrom(...["primary", "accent"])
      .map((key) => ({ type: "setThemeToken", key, value: "#123456" }) as Command),
    fc
      .boolean()
      .map((enabled) => ({ type: "toggleCapability", capability: "camera", enabled }) as Command),
  );
};

describe("commands", () => {
  it("setProp updates and undo/redo restores", () => {
    const h = new History(fitly);
    h.run({ type: "setProp", nodeId: "nd_home_t", key: "text", value: "Hi" });
    expect(findNode(h.doc, "nd_home_t")!.node.props.text).toBe("Hi");
    h.undo();
    expect(h.doc).toEqual(fitly);
    h.redo();
    expect(findNode(h.doc, "nd_home_t")!.node.props.text).toBe("Hi");
  });
  it("produces a JSON patch", () => {
    const r = apply(fitly, { type: "renameNode", nodeId: "nd_home_t", name: "X" });
    expect(r.patch.length).toBeGreaterThan(0);
  });
  it("removeScreen drops its edges", () => {
    const r = apply(fitly, { type: "removeScreen", screenId: "scr_workout" });
    expect(r.doc.navigation.edges).toHaveLength(0);
  });
  it("rejects moving a node into itself", () => {
    expect(() =>
      apply(fitly, { type: "moveNode", nodeId: "nd_home_root", parentId: "nd_home_bar", index: 0 }),
    ).toThrow();
  });
  it("property: random sequences stay valid; undo-all restores original; redo-all matches forward", () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat(), { minLength: 1, maxLength: 25 }),
        fc.integer(),
        (picks, seed) => {
          const h = new History(fitly);
          for (const [step, p] of picks.entries()) {
            const c = fc.sample(cmdArb(h.doc, step), {
              numRuns: 1,
              seed: seed + p + step * 1_000_003,
            })[0]!;
            h.run(c);
            expect(Project.safeParse(h.doc).success).toBe(true);
          }
          const forward = structuredClone(h.doc);
          while (h.canUndo) h.undo();
          expect(h.doc).toEqual(fitly);
          while (h.canRedo) h.redo();
          expect(h.doc).toEqual(forward);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("state variables", () => {
  const add = (
    doc: Project,
    name = "count",
    type: "number" | "string" | "boolean" = "number",
    initial: string | number | boolean | null = 0,
  ) => apply(doc, { type: "addVariable", variable: { name, type, initial } });
  it("adds, updates and removes, each undoable", () => {
    const h = new History(fitly);
    h.run({ type: "addVariable", variable: { name: "count", type: "number", initial: 0 } });
    h.run({ type: "updateVariable", name: "count", initial: 5 });
    expect(h.doc.state).toEqual([{ name: "count", type: "number", initial: 5 }]);
    h.run({ type: "updateVariable", name: "count", varType: "string" });
    expect(h.doc.state[0]).toEqual({ name: "count", type: "string", initial: null });
    h.run({ type: "removeVariable", name: "count" });
    expect(h.doc.state).toEqual([]);
    h.undo();
    h.undo();
    h.undo();
    h.undo();
    expect(h.doc).toEqual(fitly);
  });
  it("rejects bad names, duplicates, mismatched initials and unknown variables", () => {
    const withVar = add(fitly).doc;
    expect(() => add(fitly, "1bad")).toThrow(/Invalid/);
    expect(() => add(fitly, "has space")).toThrow(/Invalid/);
    expect(() => add(withVar)).toThrow(/Duplicate/);
    expect(() => add(fitly, "x", "number", "str")).toThrow(/must be a number/);
    expect(() => apply(withVar, { type: "updateVariable", name: "count", initial: "s" })).toThrow(
      /must be a number/,
    );
    expect(() => apply(fitly, { type: "removeVariable", name: "nope" })).toThrow(/not found/);
  });
  it("produces a JSON patch touching only state", () => {
    const r = add(fitly);
    expect(r.patch.every((o) => o.path.startsWith("/state"))).toBe(true);
  });
});

describe("flow commands", () => {
  const doc = fitly;
  const [a, b] = doc.screens;
  const undo = (r: ReturnType<typeof apply>) => apply(r.doc, r.inverse).doc;

  it("renames a screen and edits its route, undoably", () => {
    const r = apply(doc, {
      type: "updateScreen",
      screenId: b!.id,
      name: "Details",
      route: "/details/:id",
    });
    expect(r.doc.screens[1]).toMatchObject({ name: "Details", route: "/details/:id" });
    expect(undo(r)).toEqual(doc);
  });
  it("rejects bad or duplicate routes and empty names", () => {
    for (const route of ["no-slash", "/a b", "//x", "/:1x"])
      expect(() => apply(doc, { type: "updateScreen", screenId: b!.id, route })).toThrow();
    expect(() => apply(doc, { type: "updateScreen", screenId: b!.id, route: a!.route })).toThrow(
      /already used/,
    );
    expect(() => apply(doc, { type: "updateScreen", screenId: b!.id, name: " " })).toThrow();
  });
  it("sets the start screen and navigation type", () => {
    const r = apply(apply(doc, { type: "setStartScreen", screenId: b!.id }).doc, {
      type: "setNavigationType",
      navType: "tabs",
    });
    expect(r.doc.navigation).toMatchObject({ startScreen: b!.id, type: "tabs" });
    expect(() => apply(doc, { type: "setStartScreen", screenId: "nope" })).toThrow();
  });
  it("sets tabs, rejecting unknown or repeated screens", () => {
    const tabs = [{ screenId: a!.id, label: "Home", icon: "home" }];
    expect(apply(doc, { type: "setTabs", tabs }).doc.navigation.tabs).toEqual(tabs);
    expect(() => apply(doc, { type: "setTabs", tabs: [...tabs, ...tabs] })).toThrow();
    expect(() => apply(doc, { type: "setTabs", tabs: [{ screenId: "x" }] })).toThrow();
  });
  it("removing a screen also drops its tab and reassigns the start screen", () => {
    const withTab = apply(doc, {
      type: "setTabs",
      tabs: [{ screenId: a!.id, label: "H", icon: "h" }],
    }).doc;
    const r = apply(withTab, { type: "removeScreen", screenId: a!.id });
    expect(r.doc.navigation.tabs).toEqual([]);
    expect(r.doc.navigation.startScreen).toBe(r.doc.screens[0]!.id);
    expect(undo(r)).toEqual(withTab);
  });
  it("keeps the last screen", () => {
    let d = doc;
    for (const s of doc.screens.slice(1))
      d = apply(d, { type: "removeScreen", screenId: s.id }).doc;
    expect(() => apply(d, { type: "removeScreen", screenId: d.screens[0]!.id })).toThrow(
      /at least one/,
    );
  });
});

describe("capability reasons", () => {
  it("sets, trims and clears a reason, undoably", () => {
    const base = apply(fitly, {
      type: "toggleCapability",
      capability: "camera",
      enabled: true,
    }).doc;
    const r = apply(base, {
      type: "setCapabilityReason",
      capability: "camera",
      reason: "  Scan meals  ",
    });
    expect(r.doc.capabilities.find((c) => c.id === "camera")?.reason).toBe("Scan meals");
    expect(
      apply(r.doc, {
        type: "setCapabilityReason",
        capability: "camera",
        reason: " ",
      }).doc.capabilities.find((c) => c.id === "camera"),
    ).not.toHaveProperty("reason");
    expect(apply(r.doc, r.inverse).doc).toEqual(base);
  });
});

describe("collections", () => {
  const workouts = {
    id: "col_1",
    name: "workouts",
    fields: [
      { name: "title", type: "string" as const },
      { name: "reps", type: "number" as const },
    ],
    rows: [{ title: "Squat", reps: 5 }],
  };
  const withList = (d: Project, source: string): Project => {
    const c = structuredClone(d);
    c.screens[0]!.root.children.push({
      id: "nd_list",
      type: "List",
      name: "Workouts",
      props: { gap: 8, source },
      events: {},
      children: [],
    });
    return c;
  };
  it("adds a collection, undoably, and rejects bad names and duplicates", () => {
    const r = apply(fitly, { type: "addCollection", collection: workouts });
    expect(r.doc.collections).toHaveLength(1);
    expect(Project.safeParse(r.doc).success).toBe(true);
    expect(apply(r.doc, r.inverse).doc).toEqual(fitly);
    expect(() =>
      apply(r.doc, { type: "addCollection", collection: { ...workouts, id: "col_2" } }),
    ).toThrow(/already exists/);
    expect(() =>
      apply(fitly, { type: "addCollection", collection: { ...workouts, name: "class" } }),
    ).toThrow(/reserved/);
    expect(() =>
      apply(fitly, { type: "addCollection", collection: { ...workouts, name: "1x" } }),
    ).toThrow();
    expect(() =>
      apply(fitly, {
        type: "addCollection",
        collection: { ...workouts, fields: [workouts.fields[0]!, workouts.fields[0]!] },
      }),
    ).toThrow(/already exists/);
    expect(() =>
      apply(fitly, { type: "addCollection", collection: { ...workouts, rows: [{ title: 3 }] } }),
    ).toThrow(/should be a string/);
  });
  it("updates fields and rows; rows always follow the fields", () => {
    const base = apply(fitly, { type: "addCollection", collection: workouts }).doc;
    const r = apply(base, {
      type: "updateCollection",
      collectionId: "col_1",
      fields: [
        { name: "title", type: "string" },
        { name: "done", type: "boolean" },
      ],
    });
    expect(r.doc.collections[0]?.rows).toEqual([{ title: "Squat", done: false }]);
    expect(apply(r.doc, r.inverse).doc).toEqual(base);
    const grown = apply(base, {
      type: "updateCollection",
      collectionId: "col_1",
      rows: [...workouts.rows, { title: "Press", reps: 8 }],
    });
    expect(grown.doc.collections[0]?.rows).toHaveLength(2);
  });
  it("renaming a collection renames the lists that read it", () => {
    const base = apply(withList(fitly, "workouts"), {
      type: "addCollection",
      collection: workouts,
    }).doc;
    const r = apply(base, { type: "updateCollection", collectionId: "col_1", name: "sessions" });
    expect(findNode(r.doc, "nd_list")?.node.props.source).toBe("sessions");
    expect(() =>
      apply(base, { type: "updateCollection", collectionId: "col_1", name: "bad name" }),
    ).toThrow();
  });
  it("removing a collection clears the sources that pointed at it", () => {
    const base = apply(withList(fitly, "workouts"), {
      type: "addCollection",
      collection: workouts,
    }).doc;
    const r = apply(base, { type: "removeCollection", collectionId: "col_1" });
    expect(r.doc.collections).toEqual([]);
    expect(findNode(r.doc, "nd_list")?.node.props.source).toBe("");
    expect(apply(r.doc, r.inverse).doc).toEqual(base);
    expect(() => apply(base, { type: "removeCollection", collectionId: "nope" })).toThrow(
      /No collection/,
    );
  });
  it("older documents without collections still load", () => {
    const { collections: _c, ...old } = fitly;
    expect(Project.parse(old).collections).toEqual([]);
  });
});

describe("drawer navigation", () => {
  it("switches the navigator to a drawer and back, undoably", () => {
    const r = apply(fitly, { type: "setNavigationType", navType: "drawer" });
    expect(r.doc.navigation.type).toBe("drawer");
    expect(Project.safeParse(r.doc).success).toBe(true);
    expect(apply(r.doc, r.inverse).doc.navigation.type).toBe("stack");
  });
});

describe("modal screens", () => {
  const withScreen = () => {
    const d = structuredClone(fitly);
    return d;
  };
  it("makes a screen a modal and back, undoably", () => {
    const d = withScreen();
    const id = d.screens[1]!.id;
    const r = apply(d, { type: "updateScreen", screenId: id, presentation: "modal" });
    expect(r.doc.screens[1]!.presentation).toBe("modal");
    expect(Project.safeParse(r.doc).success).toBe(true);
    expect(apply(r.doc, r.inverse).doc.screens[1]!.presentation).toBeUndefined();
    expect(
      apply(r.doc, { type: "updateScreen", screenId: id, presentation: "push" }).doc.screens[1]!
        .presentation,
    ).toBe("push");
  });
  it("refuses a modal start screen, tab or menu screen", () => {
    const d = withScreen();
    expect(() =>
      apply(d, {
        type: "updateScreen",
        screenId: d.navigation.startScreen,
        presentation: "modal",
      }),
    ).toThrow(/start screen/);
    const tabbed = apply(d, {
      type: "setTabs",
      tabs: [{ screenId: d.screens[1]!.id, label: "A", icon: "home" }],
    }).doc;
    expect(() =>
      apply(tabbed, { type: "updateScreen", screenId: d.screens[1]!.id, presentation: "modal" }),
    ).toThrow(/tab or menu/);
  });
  it("refuses to make a modal the start screen or a tab", () => {
    const d = withScreen();
    const id = d.screens[1]!.id;
    const m = apply(d, { type: "updateScreen", screenId: id, presentation: "modal" }).doc;
    expect(() => apply(m, { type: "setStartScreen", screenId: id })).toThrow(/modal/);
    expect(() =>
      apply(m, { type: "setTabs", tabs: [{ screenId: id, label: "A", icon: "home" }] }),
    ).toThrow(/modal/);
  });
});

describe("guards", () => {
  const set = (d: Project, screenId: string, guard: Project["screens"][number]["guard"] | null) =>
    apply(d, { type: "setGuard", screenId, guard: guard ?? null });
  it("sets and clears a guard, undoably, and the document stays valid", () => {
    const d = structuredClone(fitlyGuard);
    const cleared = set(d, "scr_profile", null);
    expect(cleared.doc.screens.find((s) => s.id === "scr_profile")?.guard).toBeUndefined();
    const again = set(cleared.doc, "scr_profile", {
      when: "$state.signedIn",
      redirectTo: "scr_signin",
    });
    expect(Project.safeParse(again.doc).success).toBe(true);
    expect(apply(again.doc, again.inverse).doc).toEqual(cleared.doc);
  });
  it("refuses an empty condition, a missing, same or modal redirect screen", () => {
    const d = structuredClone(fitlyGuard);
    expect(() => set(d, "scr_stats", { when: " ", redirectTo: "scr_signin" })).toThrow(/condition/);
    expect(() => set(d, "scr_stats", { when: "true", redirectTo: "nope" })).toThrow(/not found/);
    expect(() => set(d, "scr_stats", { when: "true", redirectTo: "scr_stats" })).toThrow(/itself/);
    expect(() => set(d, "nope", null)).toThrow(/not found/);
    const m = apply(d, {
      type: "updateScreen",
      screenId: "scr_workout",
      presentation: "modal",
    }).doc;
    expect(() => set(m, "scr_stats", { when: "true", redirectTo: "scr_workout" })).toThrow(/modal/);
  });
  it("won't make a redirect target a modal", () => {
    expect(() =>
      apply(structuredClone(fitlyGuard), {
        type: "updateScreen",
        screenId: "scr_signin",
        presentation: "modal",
      }),
    ).toThrow(/guard redirects here/);
  });
  it("deleting the redirect screen drops the guard that used it", () => {
    const r = apply(structuredClone(fitlyGuard), { type: "removeScreen", screenId: "scr_signin" });
    expect(r.doc.screens.find((s) => s.id === "scr_profile")?.guard).toBeUndefined();
    expect(Project.safeParse(r.doc).success).toBe(true);
    expect(
      apply(r.doc, r.inverse).doc.screens.find((s) => s.id === "scr_profile")?.guard,
    ).toBeDefined();
  });
});

describe("deep links", () => {
  const set = (d: Project, links: { scheme: string; hosts: string[] } | null) =>
    apply(d, { type: "setLinks", links });
  it("turns links on and off, undoably, and the document stays valid", () => {
    const d = structuredClone(fitlyGuard);
    const on = set(d, { scheme: "fitly", hosts: ["open"] });
    expect(on.doc.navigation.links).toEqual({ scheme: "fitly", hosts: ["open"] });
    expect(Project.safeParse(on.doc).success).toBe(true);
    expect(apply(on.doc, on.inverse).doc.navigation.links).toBeUndefined();
    expect(set(on.doc, null).doc.navigation.links).toBeUndefined();
  });
  it("lowercases and de-duplicates, and an empty host list means any host", () => {
    const r = set(structuredClone(fitlyGuard), { scheme: "Fitly", hosts: ["Open", "open", " "] });
    expect(r.doc.navigation.links).toEqual({ scheme: "fitly", hosts: ["open"] });
    expect(
      set(structuredClone(fitlyGuard), { scheme: "fitly", hosts: [] }).doc.navigation.links,
    ).toEqual({
      scheme: "fitly",
      hosts: [],
    });
  });
  it.each(["http", "https", "javascript", "file", "a", "1fit", "fit ly", "fit_ly", "fitly://"])(
    "rejects the scheme %s",
    (scheme) => {
      expect(() => set(structuredClone(fitlyGuard), { scheme, hosts: [] })).toThrow();
    },
  );
  it.each(["a b", "x/y", 'o"pen', "<b>", "-bad", "a..b"])("rejects the host %s", (h) => {
    expect(() => set(structuredClone(fitlyGuard), { scheme: "fitly", hosts: [h] })).toThrow();
  });
  it("the schema rejects a document with an unsafe scheme or host", () => {
    const d = structuredClone(fitlyLinks);
    d.navigation.links = { scheme: "javascript", hosts: [] };
    expect(Project.safeParse(d).success).toBe(false);
    d.navigation.links = { scheme: "fitly", hosts: ['a"/><x'] };
    expect(Project.safeParse(d).success).toBe(false);
  });
});

describe("data source commands", () => {
  const ds = fitlyRest.dataSources[0]!;
  it("add, update and remove are undoable", () => {
    const h = new History(fitly);
    h.run({ type: "addDataSource", dataSource: ds });
    expect(h.doc.dataSources).toHaveLength(1);
    h.run({ type: "updateDataSource", dataSourceId: ds.id, patch: { path: "/posts" } });
    expect(h.doc.dataSources[0]!.path).toBe("/posts");
    h.run({ type: "removeDataSource", dataSourceId: ds.id });
    expect(h.doc.dataSources).toHaveLength(0);
    h.undo();
    h.undo();
    h.undo();
    expect(h.doc).toEqual(fitly);
  });
  it("refuses an invalid source, a duplicate name and a literal secret", () => {
    expect(() =>
      apply(fitly, { type: "addDataSource", dataSource: { ...ds, name: "class" } }),
    ).toThrow();
    const r = apply(fitly, { type: "addDataSource", dataSource: ds });
    expect(() => apply(r.doc, { type: "addDataSource", dataSource: { ...ds, id: "x" } })).toThrow(
      /exists/,
    );
    expect(() =>
      apply(r.doc, {
        type: "updateDataSource",
        dataSourceId: ds.id,
        patch: { headers: { Authorization: "Bearer abc" } },
      }),
    ).toThrow(/secret/);
  });
  it("rename follows lists and fetch actions; remove clears them", () => {
    const renamed = apply(fitlyRest, {
      type: "updateDataSource",
      dataSourceId: ds.id,
      patch: { name: "people" },
    }).doc;
    const json = JSON.stringify(renamed);
    expect(json).toContain('"source":"people"');
    expect(json).not.toContain('"source":"members"');
    const removed = apply(fitlyRest, { type: "removeDataSource", dataSourceId: ds.id }).doc;
    expect(JSON.stringify(removed)).not.toContain('"type":"fetch"');
    expect(JSON.stringify(removed)).toContain('"source":""');
  });
  it("sample rows follow the declared fields", () => {
    const d = apply(fitlyRest, {
      type: "updateDataSource",
      dataSourceId: ds.id,
      patch: { fields: [{ name: "id", type: "number" }] },
    }).doc;
    expect(d.dataSources[0]!.sample).toEqual([{ id: 1 }, { id: 2 }]);
  });
  it("a collection cannot take a data source's name, in either direction", () => {
    const r = apply(fitly, { type: "addDataSource", dataSource: ds });
    expect(() =>
      apply(r.doc, {
        type: "addCollection",
        collection: { id: "c1", name: "Members", fields: [], rows: [] },
      }),
    ).toThrow(/data source/);
    expect(() =>
      apply(r.doc, { type: "addDataSource", dataSource: { ...ds, name: "other" } }),
    ).toThrow(/id/);
  });
  it("a rename follows $data bindings in props, actions and guards", () => {
    const d = structuredClone(fitlyRest);
    d.screens[0]!.guard = { when: "$data.members.count > 0", redirectTo: d.screens[1]!.id };
    const out = apply(d, {
      type: "updateDataSource",
      dataSourceId: ds.id,
      patch: { name: "people" },
    }).doc;
    const json = JSON.stringify(out);
    expect(json).toContain("$data.people.count");
    expect(json).not.toContain("$data.members");
  });
});
