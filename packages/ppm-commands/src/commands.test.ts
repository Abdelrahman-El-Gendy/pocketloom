import fc from "fast-check";
import { Project, fitly } from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { type Command, History, apply, findNode } from "./commands";

const allNodeIds = (d: Project) => {
  const ids: string[] = [];
  const walk = (n: { id: string; children: any[] }) => { ids.push(n.id); n.children.forEach(walk); };
  d.screens.forEach((s) => walk(s.root));
  return ids;
};

const cmdArb = (doc: Project): fc.Arbitrary<Command> => {
  const ids = fc.constantFrom(...allNodeIds(doc));
  return fc.oneof(
    fc.tuple(ids, fc.string({ minLength: 1, maxLength: 8 })).map(([nodeId, v]) => ({ type: "setProp", nodeId, key: "text", value: v }) as Command),
    fc.tuple(ids, fc.string({ minLength: 1, maxLength: 8 })).map(([nodeId, name]) => ({ type: "renameNode", nodeId, name }) as Command),
    fc.tuple(ids, fc.uuid()).map(([parentId, u]) => {
      const screenId = findNode(doc, parentId)!.screen.id;
      return { type: "addNode", screenId, parentId, node: { id: `nd_${u}`, type: "Text", name: "T", props: {}, events: {}, children: [] } } as Command;
    }),
    fc.constantFrom(...["primary", "accent"]).map((key) => ({ type: "setThemeToken", key, value: "#123456" }) as Command),
    fc.boolean().map((enabled) => ({ type: "toggleCapability", capability: "camera", enabled }) as Command),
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
    expect(() => apply(fitly, { type: "moveNode", nodeId: "nd_home_root", parentId: "nd_home_bar", index: 0 })).toThrow();
  });
  it("property: random sequences stay valid; undo-all restores original; redo-all matches forward", () => {
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 25 }), fc.integer(), (picks, seed) => {
        const h = new History(fitly);
        for (const p of picks) {
          const c = fc.sample(cmdArb(h.doc), { numRuns: 1, seed: seed + p })[0]!;
          h.run(c);
          expect(Project.safeParse(h.doc).success).toBe(true);
        }
        const forward = structuredClone(h.doc);
        while (h.canUndo) h.undo();
        expect(h.doc).toEqual(fitly);
        while (h.canRedo) h.redo();
        expect(h.doc).toEqual(forward);
      }),
      { numRuns: 100 },
    );
  });
});
