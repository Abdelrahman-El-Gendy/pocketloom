import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { generate } from "@pocketloom/codegen-core";
import { composeTarget } from "@pocketloom/codegen-compose";
import { fitly } from "@pocketloom/ppm";
const out = process.argv[2]!;
for (const [p, c] of generate(composeTarget, fitly)) { const f = join(out, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
console.log("wrote sample to", out);
