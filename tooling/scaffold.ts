/** Scaffolding for new workspace packages and component specs. Pure string builders; scaffold-cli.ts does the I/O. */

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const PASCAL = /^[A-Z][A-Za-z0-9]*$/;

export const isKebab = (s: string): boolean => KEBAB.test(s);
export const isPascal = (s: string): boolean => PASCAL.test(s);

export interface PackageFiles {
  [path: string]: string;
}

/** Files for a pure TypeScript package under packages/<name>, matching the existing packages' layout. */
export function packageFiles(name: string): PackageFiles {
  if (!isKebab(name)) throw new Error(`package name must be kebab-case, got "${name}"`);
  const json = {
    name: `@pocketloom/${name}`,
    version: "0.0.0",
    private: true,
    type: "module",
    exports: { ".": "./src/index.ts" },
    scripts: {
      typecheck: "tsc -p .",
      test: "vitest run --passWithNoTests",
      build: "tsc -p .",
    },
    dependencies: {},
  };
  return {
    "package.json": `${JSON.stringify(json, null, 2)}\n`,
    "tsconfig.json": `{ "extends": "../config/tsconfig.base.json", "include": ["src"] }\n`,
    "src/index.ts": `export const name = "${name}";\n`,
    "src/index.test.ts": `import { expect, it } from "vitest";\nimport { name } from "./index";\n\nit("exports its name", () => {\n  expect(name).toBe("${name}");\n});\n`,
  };
}

/** Adds `type` to the NodeType z.enum in schema.ts. Throws if it exists already or the enum is not found. */
export function addNodeType(schema: string, type: string): string {
  if (!isPascal(type)) throw new Error(`component name must be PascalCase, got "${type}"`);
  const m = /export const NodeType = z\.enum\(\[\n([\s\S]*?)\]\);/.exec(schema);
  if (!m || m[1] === undefined) throw new Error("NodeType enum not found in schema.ts");
  if (new RegExp(`^\\s*"${type}",$`, "m").test(m[1])) throw new Error(`${type} already exists`);
  return schema.replace(m[0], `export const NodeType = z.enum([\n${m[1]}  "${type}",\n]);`);
}

/** Adds a spec skeleton to the specs record. Container components get a content-lambda friendly default. */
export function addSpec(src: string, type: string, container: boolean): string {
  if (!isPascal(type)) throw new Error(`component name must be PascalCase, got "${type}"`);
  if (new RegExp(`^  ${type}: mk\\(`, "m").test(src)) throw new Error(`${type} already has a spec`);
  const entry = `  ${type}: mk({
    type: "${type}",
    label: "${type}",
    container: ${container},
    props: [],
    events: [],
    a11y: { role: "none" },
    compose: { fn: "${type}", imports: [] },
  }),
`;
  const end = src.indexOf("\n};\n", src.indexOf("export const specs"));
  if (end < 0) throw new Error("specs record not found");
  return `${src.slice(0, end + 1)}${entry}${src.slice(end + 1)}`;
}

/** Adds `type` to the "More" palette group, creating it when missing, so the every-type-once test keeps passing. */
export function addToPalette(src: string, type: string): string {
  const more = /(\{ title: "More", types: \[)([^\]]*)(\] \},)/.exec(src);
  if (more) {
    const [whole, head, list, tail] = more;
    return src.replace(whole, `${head}${list ? `${list}, ` : ""}"${type}"${tail}`);
  }
  const end = src.indexOf("\n];\n", src.indexOf("export const paletteGroups"));
  if (end < 0) throw new Error("paletteGroups not found");
  return `${src.slice(0, end + 1)}  { title: "More", types: ["${type}"] },\n${src.slice(end + 1)}`;
}
