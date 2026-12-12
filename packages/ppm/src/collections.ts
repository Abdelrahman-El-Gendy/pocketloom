import { RESERVED } from "./reserved";
import type { Collection, CollectionField, PpmNode, Project, PropValue } from "./schema";

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Why `name` cannot name a collection or a field, or null when it is fine. */
export function identProblem(name: string, taken: readonly string[] = []): string | null {
  if (!IDENT.test(name)) return "Use letters, digits and underscores, not starting with a digit.";
  if (RESERVED.has(name)) return `"${name}" is a reserved word.`;
  if (taken.includes(name)) return `"${name}" already exists.`;
  return null;
}

/** The first thing wrong with a collection, or null. `others` are the project's other collections. */
export function collectionProblem(
  c: Collection,
  others: readonly Collection[] = [],
): string | null {
  const name = identProblem(
    c.name,
    others.filter((o) => o.id !== c.id).map((o) => o.name),
  );
  if (name) return `Collection name: ${name}`;
  const seen: string[] = [];
  for (const f of c.fields) {
    const p = identProblem(f.name, seen);
    if (p) return `Field ${f.name || "(empty)"}: ${p}`;
    seen.push(f.name);
  }
  for (const [i, row] of c.rows.entries())
    for (const [k, v] of Object.entries(row)) {
      const f = c.fields.find((x) => x.name === k);
      if (!f) return `Row ${i + 1} has a value for the unknown field ${k}.`;
      if (v !== null && typeof v !== f.type) return `Row ${i + 1}: ${k} should be a ${f.type}.`;
    }
  return null;
}

export const zeroFor = (t: CollectionField["type"]): PropValue =>
  t === "string" ? "" : t === "number" ? 0 : false;

/** A new row holding each field's zero value. */
export const blankRow = (fields: readonly CollectionField[]): Record<string, PropValue> =>
  Object.fromEntries(fields.map((f) => [f.name, zeroFor(f.type)]));

/** Rows reduced to the declared fields; a value of the wrong type becomes the field's zero. */
export function normalizeRows(
  fields: readonly CollectionField[],
  rows: readonly Record<string, PropValue>[],
): Record<string, PropValue>[] {
  return rows.map((r) =>
    Object.fromEntries(
      fields.map((f) => [
        f.name,
        typeof r[f.name] === f.type ? (r[f.name] as PropValue) : zeroFor(f.type),
      ]),
    ),
  );
}

/**
 * The collection whose row a node can read as `$item`: the nearest enclosing `List` with a known
 * `source`, when the node is that list's template (first child) or inside it.
 */
export function listScope(
  doc: Pick<Project, "screens" | "collections"> & Partial<Pick<Project, "dataSources">>,
  nodeId: string,
): Collection | undefined {
  const find = (n: PpmNode, scope: Collection | undefined): Collection | undefined | null => {
    if (n.id === nodeId) return scope;
    const src = n.type === "List" && typeof n.props.source === "string" ? n.props.source : "";
    const own = src ? rowSets(doc).find((c) => c.name === src) : undefined;
    for (const [i, c] of n.children.entries()) {
      const r = find(c, own && i === 0 ? own : scope);
      if (r !== null) return r;
    }
    return null;
  };
  for (const s of doc.screens) {
    const r = find(s.root, undefined);
    if (r !== null) return r;
  }
  return undefined;
}

/** Collections plus REST data sources (their sample rows) as one list: both feed a `List` rows and `$item` fields. */
export const rowSets = (
  doc: Pick<Project, "collections"> & Partial<Pick<Project, "dataSources">>,
): Collection[] => [
  ...doc.collections,
  ...(doc.dataSources ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    fields: d.fields,
    rows: d.sample,
  })),
];
