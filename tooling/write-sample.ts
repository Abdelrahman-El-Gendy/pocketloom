import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { composeTarget } from "@pocketloom/codegen-compose";
import { generate } from "@pocketloom/codegen-core";
import {
  fitly,
  fitlyData,
  fitlyDrawer,
  fitlyFlow,
  fitlyForm,
  fitlyGuard,
  fitlyLinks,
  fitlyModal,
  fitlyRest,
  fitlyStateful,
} from "@pocketloom/ppm";

// One switch per fixture, e.g. `SAMPLE_MODAL=1 pnpm sample out`. Not turbo tasks, so no env declarations.
const FIXTURES = [
  ["SAMPLE_LINKS", fitlyLinks],
  ["SAMPLE_GUARD", fitlyGuard],
  ["SAMPLE_MODAL", fitlyModal],
  ["SAMPLE_DRAWER", fitlyDrawer],
  ["SAMPLE_DATA", fitlyData],
  ["SAMPLE_REST", fitlyRest],
  ["SAMPLE_FORM", fitlyForm],
  ["SAMPLE_FLOW", fitlyFlow],
  ["SAMPLE_STATE", fitlyStateful],
] as const;
const doc = FIXTURES.find(([name]) => process.env[name])?.[1] ?? fitly;
const out = process.argv[2]!;
for (const [p, c] of generate(composeTarget, doc)) {
  const f = join(out, p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, c);
}
console.log("wrote sample to", out);
