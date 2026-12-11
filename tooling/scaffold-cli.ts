import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { addNodeType, addSpec, addToPalette, packageFiles } from "./scaffold";

const root = join(import.meta.dirname, "..");
const [kind, name, ...flags] = process.argv.slice(2);

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (kind === "package" && name) {
  const dir = join(root, "packages", name);
  if (existsSync(dir)) fail(`packages/${name} already exists`);
  for (const [rel, body] of Object.entries(packageFiles(name))) {
    const file = join(dir, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  console.log(`Created packages/${name}. Run: pnpm install, then pnpm boundaries.`);
} else if (kind === "component" && name) {
  const schema = join(root, "packages/ppm/src/schema.ts");
  const specs = join(root, "packages/component-specs/src/index.ts");
  const next = {
    schema: addNodeType(readFileSync(schema, "utf8"), name),
    specs: addToPalette(
      addSpec(readFileSync(specs, "utf8"), name, flags.includes("--container")),
      name,
    ),
  };
  writeFileSync(schema, next.schema);
  writeFileSync(specs, next.specs);
  console.log(
    `Added ${name} to the schema, the spec table and the palette. Still to do: props, web renderer, Compose emitter, tests (see .claude/skills/add-component).`,
  );
} else {
  fail("usage: pnpm new:package <kebab-name> | pnpm new:component-spec <PascalName> [--container]");
}
