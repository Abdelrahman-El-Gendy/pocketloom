import { fitly, Project } from "@pocketloom/ppm";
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
