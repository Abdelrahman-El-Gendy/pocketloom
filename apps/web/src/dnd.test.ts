import { fitly, type Project } from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { collectNames, computeDrop, defaultTarget, type RectOf } from "./dnd";

// Home screen: root Column > [AppBar (nd_scr_home_bar), Greeting (nd_home_t), StartWorkout (nd_home_b)]
// stacked vertically, 100px apart: bar 0-40, greeting 100-140, button 200-240.
const rects: Record<string, { top: number; height: number }> = {
  nd_scr_home_bar: { top: 0, height: 40 },
  nd_home_t: { top: 100, height: 40 },
  nd_home_b: { top: 200, height: 40 },
};
const rectOf: RectOf = (id) => {
  const r = rects[id];
  return r ? { left: 0, width: 300, ...r } : null;
};
const at = (y: number) => ({ x: 10, y });
const NEW = { kind: "new", type: "Text" } as const;

describe("computeDrop", () => {
  it("over a container, picks the slot by pointer position", () => {
    expect(computeDrop(fitly, NEW, "nd_scr_home_root", at(5), rectOf)).toEqual({
      parentId: "nd_scr_home_root",
      index: 0,
    });
    expect(computeDrop(fitly, NEW, "nd_scr_home_root", at(150), rectOf)).toEqual({
      parentId: "nd_scr_home_root",
      index: 2,
    });
    expect(computeDrop(fitly, NEW, "nd_scr_home_root", at(999), rectOf)).toEqual({
      parentId: "nd_scr_home_root",
      index: 3,
    });
  });
  it("over a leaf, inserts before or after it in its parent", () => {
    expect(computeDrop(fitly, NEW, "nd_home_t", at(105), rectOf)).toEqual({
      parentId: "nd_scr_home_root",
      index: 1,
    });
    expect(computeDrop(fitly, NEW, "nd_home_t", at(135), rectOf)).toEqual({
      parentId: "nd_scr_home_root",
      index: 2,
    });
  });
  it("moving: indexes are relative to the list without the moved node", () => {
    // Move the button (index 2) above the greeting: the others are [bar, greeting] -> slot 1.
    expect(
      computeDrop(fitly, { kind: "move", id: "nd_home_b" }, "nd_home_t", at(105), rectOf),
    ).toEqual({
      parentId: "nd_scr_home_root",
      index: 1,
    });
    // Move the bar (index 0) below the greeting: others are [greeting, button] -> after greeting = 1.
    expect(
      computeDrop(fitly, { kind: "move", id: "nd_scr_home_bar" }, "nd_home_t", at(135), rectOf),
    ).toEqual({
      parentId: "nd_scr_home_root",
      index: 1,
    });
  });
  it("rejects dropping a node onto itself, onto its descendant, or moving a screen root", () => {
    expect(
      computeDrop(fitly, { kind: "move", id: "nd_home_t" }, "nd_home_t", at(120), rectOf),
    ).toBeNull();
    expect(
      computeDrop(fitly, { kind: "move", id: "nd_scr_home_root" }, "nd_home_t", at(120), rectOf),
    ).toBeNull();
    expect(
      computeDrop(fitly, { kind: "move", id: "nope" }, "nd_home_t", at(120), rectOf),
    ).toBeNull();
    expect(computeDrop(fitly, NEW, "missing", at(0), rectOf)).toBeNull();
  });
  it("rejects moving a container into its own subtree", () => {
    const doc: Project = structuredClone(fitly);
    const root = doc.screens[0]!.root;
    root.children.push({
      id: "c1",
      type: "Card",
      name: "Card",
      props: {},
      events: {},
      children: [],
    });
    const card = root.children.at(-1)!;
    card.children.push({
      id: "c2",
      type: "Column",
      name: "Inner",
      props: {},
      events: {},
      children: [],
    });
    expect(computeDrop(doc, { kind: "move", id: "c1" }, "c2", at(0), rectOf)).toBeNull();
  });
  it("Row containers use the horizontal axis; Box appends", () => {
    const doc: Project = structuredClone(fitly);
    const root = doc.screens[0]!.root;
    const kid = (id: string) => ({
      id,
      type: "Text" as const,
      name: id,
      props: {},
      events: {},
      children: [],
    });
    root.children.push({
      id: "row",
      type: "Row",
      name: "Row",
      props: {},
      events: {},
      children: [kid("a"), kid("b")],
    });
    root.children.push({
      id: "box",
      type: "Box",
      name: "Box",
      props: {},
      events: {},
      children: [kid("c")],
    });
    const rx: RectOf = (id) =>
      ({
        a: { left: 0, top: 0, width: 50, height: 20 },
        b: { left: 60, top: 0, width: 50, height: 20 },
      })[id as "a"] ?? null;
    expect(computeDrop(doc, NEW, "row", { x: 70, y: 500 }, rx)).toEqual({
      parentId: "row",
      index: 1,
    });
    expect(computeDrop(doc, NEW, "row", { x: 200, y: 0 }, rx)).toEqual({
      parentId: "row",
      index: 2,
    });
    expect(computeDrop(doc, NEW, "box", { x: 0, y: 0 }, rx)).toEqual({ parentId: "box", index: 1 });
  });
});

describe("defaultTarget", () => {
  it("appends to a selected container, goes after a selected leaf, else the screen root", () => {
    expect(defaultTarget(fitly, "nd_scr_home_root", "scr_home")).toEqual({
      parentId: "nd_scr_home_root",
      index: 3,
    });
    expect(defaultTarget(fitly, "nd_home_t", "scr_home")).toEqual({
      parentId: "nd_scr_home_root",
      index: 2,
    });
    expect(defaultTarget(fitly, null, "scr_workout")).toEqual({
      parentId: "nd_scr_workout_root",
      index: 3,
    });
  });
});

it("collectNames gathers every node name", () => {
  expect(collectNames(fitly).has("Greeting")).toBe(true);
});
