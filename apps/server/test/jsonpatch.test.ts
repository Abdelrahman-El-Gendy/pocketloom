import { describe, expect, it } from "vitest";
import { applyPatch, PatchError } from "../src/jsonpatch";

describe("jsonpatch", () => {
  const doc = { a: { b: [1, 2, 3] }, "x/y": 1 };
  it("replace/add/remove", () => {
    expect(applyPatch(doc, [{ op: "replace", path: "/a/b/1", value: 9 }]).a.b).toEqual([1, 9, 3]);
    expect(applyPatch(doc, [{ op: "add", path: "/a/b/-", value: 4 }]).a.b).toEqual([1, 2, 3, 4]);
    expect(applyPatch(doc, [{ op: "remove", path: "/a/b/0" }]).a.b).toEqual([2, 3]);
    expect(applyPatch(doc, [{ op: "replace", path: "/x~1y", value: 2 }])["x/y"]).toBe(2);
  });
  it("does not mutate input", () => {
    applyPatch(doc, [{ op: "remove", path: "/a" }]);
    expect(doc.a.b).toHaveLength(3);
  });
  it("rejects prototype pollution and missing paths", () => {
    expect(() => applyPatch(doc, [{ op: "add", path: "/__proto__/x", value: 1 }])).toThrow(
      PatchError,
    );
    expect(() => applyPatch(doc, [{ op: "replace", path: "/nope/x", value: 1 }])).toThrow(
      PatchError,
    );
    expect(() => applyPatch(doc, [{ op: "replace", path: "/a/b/9", value: 1 }])).toThrow(
      PatchError,
    );
  });
});
