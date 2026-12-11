import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { composeTarget } from "@pocketloom/codegen-compose";
import { generate } from "@pocketloom/codegen-core";
import { fitly, fitlyStateful } from "@pocketloom/ppm";

// SAMPLE_STATE=1 builds the stateful fixture (used to prove bindings compile). Not a turbo task, so no env declaration.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: standalone tooling script
const withState = Boolean(process.env.SAMPLE_STATE);
const out = process.argv[2]!;
for (const [p, c] of generate(composeTarget, withState ? fitlyStateful : fitly)) {
  const f = join(out, p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, c);
}
console.log("wrote sample to", out);
