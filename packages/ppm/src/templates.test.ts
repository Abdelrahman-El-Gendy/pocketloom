import { describe, expect, it } from "vitest";
import { Project } from "./schema";
import { appIdProblem, newProject, suggestAppId, TEMPLATES, type TemplateId } from "./templates";

describe("bundle id", () => {
  it.each([
    ["com.studio.myapp", null],
    ["", "Enter"],
    ["myapp", "reverse-domain"],
    ["Com.Studio.App", "lowercase"],
    ["com.1studio.app", "start with a letter"],
    ["com..app", "empty part"],
    ["com.studio.app.", "empty part"],
    ["com.my-app.x", "letters, digits"],
  ])("%s", (v, msg) => {
    const p = appIdProblem(v);
    if (msg === null) expect(p).toBeNull();
    else expect(p).toContain(msg);
  });
  it("suggests a valid id from any name", () => {
    for (const n of ["Bento Eats!", "  Ünï Cødé ", "123 Go", "", "***"]) {
      expect(appIdProblem(suggestAppId(n, "My Studio"))).toBeNull();
    }
    expect(suggestAppId("Bento Eats", "studio")).toBe("com.studio.bentoeats");
  });
});

describe("newProject", () => {
  const ids: TemplateId[] = ["blank", "fitly", "fitly-state", "fitly-flow"];
  it.each(ids)("builds a valid %s project", (template) => {
    const doc = newProject({
      name: " Orbit ",
      appId: "com.studio.orbit",
      template,
      theme: { kind: "cupertino" },
    });
    expect(Project.safeParse(doc).success).toBe(true);
    expect(doc.name).toBe("Orbit");
    expect(doc.appId).toBe("com.studio.orbit");
    expect(doc.theme.platformStyle).toBe("cupertino");
    expect(doc.screens.length).toBe(TEMPLATES.find((t) => t.id === template)?.screens);
    expect(doc.screens.some((s) => s.id === doc.navigation.startScreen)).toBe(true);
  });
  it("does not share objects with the fixtures", () => {
    const a = newProject({
      name: "A",
      appId: "com.a.b",
      template: "fitly",
      theme: { kind: "material" },
    });
    a.screens[0]!.name = "Changed";
    const b = newProject({
      name: "B",
      appId: "com.a.c",
      template: "fitly",
      theme: { kind: "material" },
    });
    expect(b.screens[0]!.name).not.toBe("Changed");
  });
  it("blank projects get unique ids", () => {
    const mk = () =>
      newProject({ name: "X", appId: "com.a.b", template: "blank", theme: { kind: "material" } });
    expect(mk().id).not.toBe(mk().id);
  });
  it("applies a custom primary colour", () => {
    const d = newProject({
      name: "X",
      appId: "com.a.b",
      template: "blank",
      theme: { kind: "custom", primary: "#112233" },
    });
    expect(d.theme.tokens.primary).toBe("#112233");
  });
  it("rejects bad input", () => {
    expect(() =>
      newProject({ name: " ", appId: "com.a.b", template: "blank", theme: { kind: "material" } }),
    ).toThrow();
    expect(() =>
      newProject({ name: "X", appId: "nope", template: "blank", theme: { kind: "material" } }),
    ).toThrow();
  });
});
