import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { composeTarget } from "@pocketloom/codegen-compose";
import { generate } from "@pocketloom/codegen-core";
import { fitly, fitlyData, fitlyDrawer, fitlyFlow, fitlyStateful } from "@pocketloom/ppm";

// SAMPLE_STATE=1 builds the stateful fixture (used to prove bindings compile). Not a turbo task, so no env declaration.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: standalone tooling script
const withState = Boolean(process.env.SAMPLE_STATE);
// SAMPLE_FLOW=1 builds the tabs + route-parameter fixture.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: dev tooling switch, not a turbo task
const withFlow = Boolean(process.env.SAMPLE_FLOW);
// SAMPLE_DATA=1 builds the mock-data fixture (a list bound to a collection).
// biome-ignore lint/suspicious/noUndeclaredEnvVars: dev tooling switch, not a turbo task
const withData = Boolean(process.env.SAMPLE_DATA);
// SAMPLE_DRAWER=1 builds the side-menu navigation fixture.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: dev tooling switch, not a turbo task
const withDrawer = Boolean(process.env.SAMPLE_DRAWER);
const out = process.argv[2]!;
for (const [p, c] of generate(
  composeTarget,
  withDrawer
    ? fitlyDrawer
    : withData
      ? fitlyData
      : withFlow
        ? fitlyFlow
        : withState
          ? fitlyStateful
          : fitly,
)) {
  const f = join(out, p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, c);
}
console.log("wrote sample to", out);
