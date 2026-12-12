import { describe, expect, it } from "vitest";
import {
  dataSourceProblem,
  dataSourceUrl,
  fitly,
  fitlyRest,
  inferFields,
  itemsAt,
  Project,
  rowSets,
  rowsFromJson,
} from "./index";

const base = fitlyRest.dataSources[0]!;
const problem = (patch: object) =>
  dataSourceProblem({ ...base, ...patch }, { dataSources: [], collections: [] });

describe("data source rules", () => {
  it("the fixture is valid", () => expect(Project.safeParse(fitlyRest).success).toBe(true));
  it("older documents without the new fields still parse", () => {
    const old = { ...structuredClone(fitly), dataSources: [{ id: "d", name: "x", baseUrl: "" }] };
    const r = Project.parse(old);
    expect(r.dataSources[0]).toMatchObject({ method: "GET", path: "", headers: {}, fields: [] });
  });
  it("refuses a literal key but accepts a placeholder", () => {
    expect(problem({ headers: { Authorization: "Bearer abc" } })).toMatch(/secret/);
    expect(problem({ headers: { "X-Api-Key": "{{KEY}}" } })).toBeNull();
    expect(problem({ headers: { Accept: "application/json" } })).toBeNull();
  });
  it("refuses credentials smuggled through the URL, the path or any credential-like header", () => {
    expect(problem({ baseUrl: "https://user:pass@host.com" })).toMatch(/user name or password/);
    expect(problem({ path: "/v1/items?api_key=sk_live_1" })).toMatch(/query/);
    expect(problem({ headers: { "X-Custom-Token": "abc" } })).toMatch(/secret/);
    expect(problem({ headers: { "Private-Token": "abc" } })).toMatch(/secret/);
    expect(problem({ headers: { Authorization: "Bearer {{API_TOKEN}}" } })).toBeNull();
  });
  it("keeps names clear of the generated code and of each other's capitals", () => {
    expect(problem({ name: "scope" })).toMatch(/generated code/);
    expect(problem({ name: "Data" })).toMatch(/generated code/);
    const p = dataSourceProblem(
      { ...base, id: "o", name: "Members" },
      { dataSources: [base], collections: [] },
    );
    expect(p).toMatch(/already exists|capitals/);
  });
  it("checks url, path, items path, header names and field names", () => {
    expect(problem({ baseUrl: "https://a.com/v1" })).toMatch(/Base URL/);
    expect(problem({ path: "users" })).toMatch(/start with/);
    expect(problem({ itemsPath: "a..b" })).toMatch(/dot path/);
    expect(problem({ headers: { "bad name": "x" } })).toMatch(/Header/);
    expect(problem({ fields: [{ name: "class", type: "string" }], sample: [] })).toMatch(
      /reserved/,
    );
  });
  it("names are unique across data sources and collections", () => {
    const p = dataSourceProblem({ ...base, id: "other" }, { dataSources: [base], collections: [] });
    expect(p).toMatch(/already exists/);
    expect(
      dataSourceProblem(
        { ...base, name: "workouts" },
        { dataSources: [], collections: [{ id: "c", name: "workouts", fields: [], rows: [] }] },
      ),
    ).toMatch(/already exists/);
  });
  it("reads items from a dot path and infers flat fields", () => {
    const json = {
      data: { items: [{ id: 1, name: "a", ok: true, nested: { x: 1 }, "bad-key": 2 }] },
    };
    expect(itemsAt(json, "data.items")).toHaveLength(1);
    expect(itemsAt(json, "data.nope")).toBeNull();
    expect(itemsAt([1], "")).toEqual([1]);
    expect(inferFields(json, "data.items")).toEqual([
      { name: "id", type: "number" },
      { name: "name", type: "string" },
      { name: "ok", type: "boolean" },
    ]);
    expect(inferFields([], "")).toEqual([]);
  });
  it("reduces rows to the fields, zeroing a mistyped value", () => {
    expect(
      rowsFromJson([{ id: "x", name: "a", extra: 1 }], "", [
        { name: "id", type: "number" },
        { name: "name", type: "string" },
      ]),
    ).toEqual([{ id: 0, name: "a" }]);
  });
  it("joins base URL and path and exposes sources as row sets", () => {
    expect(dataSourceUrl({ baseUrl: "https://a.com/", path: "/u" })).toBe("https://a.com/u");
    expect(rowSets(fitlyRest).map((c) => c.name)).toEqual(["members"]);
  });
});
