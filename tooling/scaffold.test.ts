import { describe, expect, it } from "vitest";
import { addNodeType, addSpec, addToPalette, packageFiles } from "./scaffold";

const schema = `export const NodeType = z.enum([\n  "Column",\n  "Row",\n]);\nexport type NodeType = z.infer<typeof NodeType>;`;
const specs = `export const specs = {\n  Row: mk({}),\n};\n\nexport const paletteGroups = [\n  { title: "Layout", types: ["Row"] },\n];\n`;

describe("packageFiles", () => {
  it("emits a package with a passing smoke test", () => {
    const f = packageFiles("geo-utils");
    expect(JSON.parse(f["package.json"] ?? "").name).toBe("@pocketloom/geo-utils");
    expect(Object.keys(f)).toContain("src/index.test.ts");
  });
  it("rejects bad names", () => {
    for (const n of ["Bad", "a_b", "-x", "", "x-"]) expect(() => packageFiles(n)).toThrow();
  });
});

describe("addNodeType", () => {
  it("appends to the enum", () => {
    expect(addNodeType(schema, "Chip")).toContain('  "Row",\n  "Chip",\n]);');
  });
  it("refuses duplicates and non-Pascal names", () => {
    expect(() => addNodeType(schema, "Row")).toThrow(/already exists/);
    expect(() => addNodeType(schema, "chip")).toThrow(/PascalCase/);
  });
});

describe("addSpec and addToPalette", () => {
  it("adds a spec before the closing brace", () => {
    const out = addSpec(specs, "Chip", true);
    expect(out).toContain('  Chip: mk({\n    type: "Chip",');
    expect(out).toContain("container: true");
    expect(() => addSpec(out, "Chip", false)).toThrow(/already has a spec/);
  });
  it("creates the More group once, then extends it", () => {
    const one = addToPalette(specs, "Chip");
    expect(one).toContain('{ title: "More", types: ["Chip"] },');
    expect(addToPalette(one, "Badge")).toContain('types: ["Chip", "Badge"]');
  });
});
