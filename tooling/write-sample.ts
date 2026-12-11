import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { composeTarget } from "@pocketloom/codegen-compose";
import { generate } from "@pocketloom/codegen-core";
import { fitly, fitlyFlow, fitlyStateful } from "@pocketloom/ppm";

// SAMPLE_STATE=1 builds the stateful fixture (used to prove bindings compile). Not a turbo task, so no env declaration.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: standalone tooling script
const withState = Boolean(process.env.SAMPLE_STATE);
// SAMPLE_FLOW=1 builds the tabs + route-parameter fixture.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: dev tooling switch, not a turbo task
const withFlow = Boolean(process.env.SAMPLE_FLOW);
const out = process.argv[2]!;
for (const [p, c] of generate(
  composeTarget,
  withFlow ? fitlyFlow : withState ? fitlyStateful : fitly,
)) {
  const f = join(out, p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, c);
}
console.log("wrote sample to", out);
