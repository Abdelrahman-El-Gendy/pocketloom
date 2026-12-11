import { Project, SCHEMA_VERSION } from "./schema";

type Raw = { schemaVersion?: number; [k: string]: unknown };
/** Forward-only migrations: index i migrates version i+1 -> i+2. v1 is the baseline. */
export const migrations: Array<(doc: Raw) => Raw> = [];

export function migrate(input: unknown): Project {
  let doc = input as Raw;
  let v = doc.schemaVersion ?? 1;
  if (v > SCHEMA_VERSION) throw new Error(`Unsupported future schemaVersion ${v}`);
  while (v < SCHEMA_VERSION) {
    const step = migrations[v - 1];
    if (!step) throw new Error(`Missing migration from v${v}`);
    doc = { ...step(doc), schemaVersion: v + 1 };
    v += 1;
  }
  return Project.parse(doc);
}
