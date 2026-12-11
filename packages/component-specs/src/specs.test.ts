import { NodeType, PpmNodeSchema } from "@pocketloom/ppm";
import { expect, it } from "vitest";
import { createNode, paletteGroups, specs } from "./index";

it("every node type has exactly one spec", () => {
  expect(Object.keys(specs).sort()).toEqual([...NodeType.options].sort());
  for (const [k, s] of Object.entries(specs)) expect(s.type).toBe(k);
});

it("palette groups cover every node type exactly once", () => {
  const all = paletteGroups.flatMap((g) => g.types).sort();
  expect(all).toEqual([...NodeType.options].sort());
});
it("createNode yields schema-valid nodes with spec defaults for every type", () => {
  for (const type of NodeType.options) {
    const node = createNode(type);
    expect(PpmNodeSchema.safeParse(node).success, type).toBe(true);
    expect(node.children).toEqual([]);
  }
  expect(createNode("Button").props).toMatchObject({ label: "Button", variant: "filled" });
  expect(createNode("Text").props.text).toBe("Text");
});
it("createNode makes unique ids and unique names", () => {
  const a = createNode("Button");
  const b = createNode("Button", new Set([a.name]));
  const c = createNode("TopAppBar");
  expect(a.id).not.toBe(b.id);
  expect(b.name).toBe("Button2");
  expect(c.name).toBe("TopAppBar");
});
