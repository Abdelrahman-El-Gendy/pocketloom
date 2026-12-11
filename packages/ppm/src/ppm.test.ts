import { describe, expect, it } from "vitest";
import { fitly, migrate, Project, projectJsonSchema } from "./index";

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
