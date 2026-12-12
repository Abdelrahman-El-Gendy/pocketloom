import { describe, expect, it } from "vitest";
import {
  fitlyLinks,
  hostProblem,
  linkFor,
  matchLink,
  routeShape,
  schemeProblem,
  suggestScheme,
} from "./index";

const doc = () => structuredClone(fitlyLinks);

describe("matchLink", () => {
  it("opens a screen by route and decodes parameters", () => {
    expect(matchLink(doc(), "fitly://open/workout/3")).toEqual({
      screenId: "scr_detail",
      args: { id: "3" },
    });
    expect(matchLink(doc(), "fitly://open/workout/a%20b")?.args).toEqual({ id: "a b" });
  });
  it("ignores query, fragment, a trailing slash and the case of scheme and host", () => {
    expect(matchLink(doc(), "FITLY://Open/workout/3/?utm=x#top")?.args).toEqual({ id: "3" });
  });
  it("rejects another scheme, another host, an unknown path and a bad escape", () => {
    expect(matchLink(doc(), "other://open/workout/3")).toBeNull();
    expect(matchLink(doc(), "fitly://evil/workout/3")).toBeNull();
    expect(matchLink(doc(), "fitly://open/nowhere")).toBeNull();
    expect(matchLink(doc(), "fitly://open/workout/%E0%A4%A")).toBeNull();
    expect(matchLink(doc(), "fitly://open/workout/")?.screenId).toBe("scr_workout"); // trailing slash ignored: the /workout screen
    expect(matchLink(doc(), "not a url")).toBeNull();
  });
  it("accepts any host when none are configured, and does nothing while links are off", () => {
    const d = doc();
    d.navigation.links = { scheme: "fitly", hosts: [] };
    expect(matchLink(d, "fitly://anything/workout/3")?.screenId).toBe("scr_detail");
    delete d.navigation.links;
    expect(matchLink(d, "fitly://open/workout/3")).toBeNull();
  });
  it("prefers written-out segments over parameters, then the screen declared first", () => {
    const d = doc();
    const tpl = d.screens.find((s) => s.id === "scr_detail")!;
    d.screens.push({ ...structuredClone(tpl), id: "scr_new", route: "/workout/new" });
    expect(matchLink(d, "fitly://open/workout/new")?.screenId).toBe("scr_new");
    expect(matchLink(d, "fitly://open/workout/7")?.screenId).toBe("scr_detail");
  });
});

describe("link helpers", () => {
  it("shows the link a screen answers to", () => {
    const d = doc();
    expect(linkFor(d, d.screens.find((s) => s.id === "scr_detail")!)).toBe(
      "fitly://open/workout/:id",
    );
    delete d.navigation.links;
    expect(linkFor(d, d.screens[0]!)).toBeNull();
  });
  it("compares routes by shape", () => {
    expect(routeShape("/a/:x/b")).toBe(routeShape("/a/:y/b"));
    expect(routeShape("/a/:x")).not.toBe(routeShape("/a/b"));
  });
  it("validates schemes and hosts", () => {
    expect(schemeProblem("fitly")).toBeNull();
    expect(schemeProblem("https")).toMatch(/reserved/);
    expect(hostProblem("links.example.com")).toBeNull();
    expect(hostProblem("Bad Host")).not.toBeNull();
  });
});

describe("suggestScheme", () => {
  it.each([
    ["Fitly", "fitly"],
    ["7 Minute", "app7minute"],
    ["Data", "dataapp"],
    ["A", "aapp"],
    ["!!!", "app"],
    ["x".repeat(50), "x".repeat(32)],
  ])("%s gives a usable scheme", (name, want) => {
    const got = suggestScheme(name);
    expect(got).toBe(want);
    expect(schemeProblem(got)).toBeNull();
  });
  it("blocks schemes other apps own", () => {
    for (const s of ["market", "geo", "mms", "sip", "chrome", "android-app"])
      expect(schemeProblem(s)).toMatch(/reserved/);
  });
});
