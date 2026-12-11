import { describe, expect, it } from "vitest";
import { fitly, fitlyData, listScope, migrate, Project, projectJsonSchema } from "./index";

describe("ppm", () => {
  it("validates the Fitly fixture with 5 screens", () => {
    expect(Project.parse(fitly).screens).toHaveLength(5);
  });
  it("rejects invalid appId", () => {
    expect(Project.safeParse({ ...fitly, appId: "Bad Id" }).success).toBe(false);
  });
  it("migrates v1 baseline unchanged", () => {
    expect(migrate(fitly)).toEqual(fitly);
  });
  it("rejects future versions", () => {
    expect(() => migrate({ ...fitly, schemaVersion: 99 })).toThrow();
  });
  it("derives a JSON Schema", () => {
    expect(projectJsonSchema()).toHaveProperty("properties.screens");
  });
});

describe("listScope", () => {
  it("is the collection for the template and its descendants, not for siblings or outside", () => {
    expect(listScope(fitlyData, "nd_stats_row")?.name).toBe("workouts");
    expect(listScope(fitlyData, "nd_stats_list")).toBeUndefined(); // the list itself reads no row
    expect(listScope(fitlyData, "nd_st_t")).toBeUndefined();
    expect(listScope(fitlyData, "missing")).toBeUndefined();
    const d = structuredClone(fitlyData);
    d.screens.find((s) => s.id === "scr_stats")!.root.children.at(-1)!.props.source = "nope";
    expect(listScope(d, "nd_stats_row")).toBeUndefined();
  });
});
