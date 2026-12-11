import { fitly } from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { lint } from "./index";

const rules = (d = fitly) => lint(d).map((i) => i.rule);
describe("flow-lint", () => {
  it("fixture has no errors", () =>
    expect(lint(fitly).filter((i) => i.severity === "error")).toEqual([]));
  it("flags unreachable screens (stats, profile, settings)", () =>
    expect(rules().filter((r) => r === "unreachable-screen")).toHaveLength(3));
  it("duplicate route", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.route = "/home";
    expect(rules(d)).toContain("duplicate-route");
  });
  it("dead end", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.root.children = [];
    expect(rules(d)).toContain("dead-end");
  });
  it("route param without provider", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.route = "/w/:id";
    expect(rules(d)).toContain("missing-route-param");
  });
  it("tab without icon", () => {
    const d = structuredClone(fitly);
    d.navigation.tabs = [{ screenId: "scr_stats" }];
    expect(rules(d)).toContain("tab-missing-label-or-icon");
  });
  it("missing permission reason", () => {
    const d = structuredClone(fitly);
    d.capabilities = [{ id: "camera", enabled: true }];
    expect(rules(d)).toContain("missing-permission-reason");
  });
  it("permission action needs capability", () => {
    const d = structuredClone(fitly);
    d.screens[0]!.root.children[1]!.events.onClick = [
      { type: "requestPermission", capability: "camera" },
    ];
    expect(rules(d)).toContain("missing-capability");
  });
});
