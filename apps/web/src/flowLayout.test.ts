import { fitly, fitlyFlow, fitlyGuard } from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { CARD_H, CARD_W, edgePath, flowEdges, flowLayout } from "./flowLayout";

describe("flowEdges", () => {
  it("derives arrows from navigate actions and edges, merged per pair", () => {
    const e = flowEdges(fitly);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ from: "scr_home", to: "scr_workout" });
    expect(e[0]?.labels).toContain("StartWorkout.onClick");
  });
  it("draws a guard's redirect as a dashed arrow unless a real link already exists", () => {
    const g = flowEdges(fitlyGuard).find((e) => e.from === "scr_profile" && e.to === "scr_signin");
    expect(g?.guard).toBe(true);
    expect(g?.labels).toEqual(["guard: $state.signedIn"]);
    // The Sign in button navigates to Profile, a real link the other way: it is not a guard arrow.
    const back = flowEdges(fitlyGuard).find(
      (e) => e.from === "scr_signin" && e.to === "scr_profile",
    );
    expect(back?.guard).toBeUndefined();
  });
  it("drops self links and links to missing screens", () => {
    const d = structuredClone(fitly);
    d.navigation.edges.push(
      { id: "e2", from: "scr_home", to: "scr_home" },
      { id: "e3", from: "scr_home", to: "gone" },
    );
    expect(flowEdges(d)).toHaveLength(1);
  });
});

describe("flowLayout", () => {
  it("puts the start screen first and its targets one column right", () => {
    const p = flowLayout(fitly);
    expect(p.get("scr_home")?.x).toBe(0);
    expect(p.get("scr_workout")?.x).toBeGreaterThan(0);
  });
  it("places every screen exactly once, with no overlapping cards", () => {
    for (const d of [fitly, fitlyFlow]) {
      const p = flowLayout(d);
      expect(p.size).toBe(d.screens.length);
      const cells = [...p.values()].map((c) => `${c.x}:${c.y}`);
      expect(new Set(cells).size).toBe(cells.length);
    }
  });
  it("tabs are roots in the first column; unreachable screens go last", () => {
    const p = flowLayout(fitlyFlow);
    for (const t of fitlyFlow.navigation.tabs) expect(p.get(t.screenId)?.x).toBe(0);
    expect(p.get("scr_settings")?.x).toBeGreaterThan(p.get("scr_detail")?.x ?? 0 - 1);
  });
});

describe("edgePath", () => {
  it("goes right-to-left forwards and underneath for back links", () => {
    const a = { x: 0, y: 0 },
      b = { x: 300, y: 0 };
    expect(edgePath(a, b).startsWith(`M${CARD_W},${CARD_H / 2}`)).toBe(true);
    expect(edgePath(b, a)).toContain(`${CARD_H + 48}`);
  });
});
