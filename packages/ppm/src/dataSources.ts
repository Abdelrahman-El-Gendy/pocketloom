import { identProblem, zeroFor } from "./collections";
import {
  type CollectionField,
  type DataSource,
  type Project,
  type PropValue,
  SECRET_HEADER,
} from "./schema";

/** A header value that names a build-time secret instead of holding it: `{{API_KEY}}`. */
export const SECRET_PLACEHOLDER = /^\{\{[A-Z][A-Z0-9_]*\}\}$/;
/** A header value that holds a placeholder, optionally after a literal prefix: `Bearer {{TOKEN}}`. */
export const PLACEHOLDER_IN_VALUE = /^([^{}]*)\{\{([A-Z][A-Z0-9_]*)\}\}$/;
/** Names that would collide with what the generated `Data.kt` declares itself (compared in lower case). */
const TAKEN_BY_CODEGEN = new Set(["scope", "client", "data", "uistate", "buildsecrets", "request"]);
const HEADER_NAME = /^[A-Za-z0-9-]+$/;

/** The first thing wrong with a data source, or null. `project` supplies the names already taken. */
export function dataSourceProblem(
  d: DataSource,
  project: Pick<Project, "dataSources" | "collections">,
): string | null {
  const taken = [
    ...project.dataSources.filter((o) => o.id !== d.id).map((o) => o.name),
    ...project.collections.map((c) => c.name),
  ];
  const name = identProblem(d.name, taken);
  if (name) return `Data source name: ${name}`;
  if (TAKEN_BY_CODEGEN.has(d.name.toLowerCase()))
    return `Data source name: "${d.name}" is used by the generated code.`;
  if (taken.some((t) => t.toLowerCase() === d.name.toLowerCase()))
    return `Data source name: ${d.name} differs from another name only by capitals.`;
  if (/^https?:\/\/[^/?#]*@/i.test(d.baseUrl))
    return "Base URL cannot hold a user name or password: documents never hold credentials.";
  if (d.baseUrl && !/^https?:\/\/[^\s/?#@]+$/i.test(d.baseUrl.replace(/\/+$/, "")))
    return "Base URL must be http(s)://host, with no path (put that in Path).";
  if (d.path && !d.path.startsWith("/")) return "Path must start with /.";
  if (/[\s#?]/.test(d.path))
    return "Path cannot contain spaces, # or ?: query strings could carry a key, so they are not supported yet.";
  for (const [k, v] of Object.entries(d.headers)) {
    if (!HEADER_NAME.test(k)) return `Header ${k || "(empty)"}: use letters, digits and dashes.`;
    if (SECRET_HEADER.test(k) && !PLACEHOLDER_IN_VALUE.test(v))
      return `Header ${k} would carry a secret. Documents never hold keys: write a placeholder such as {{API_KEY}} (or Bearer {{TOKEN}}) and fill it in BuildSecrets.kt of the generated app.`;
    if (/[\r\n]/.test(v)) return `Header ${k}: no line breaks.`;
  }
  if (d.itemsPath && !/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/.test(d.itemsPath))
    return "Items path is a dot path such as data.items.";
  const seen: string[] = [];
  for (const f of d.fields) {
    const p = identProblem(f.name, seen);
    if (p) return `Field ${f.name || "(empty)"}: ${p}`;
    seen.push(f.name);
  }
  for (const [i, row] of d.sample.entries())
    for (const [k, v] of Object.entries(row)) {
      const f = d.fields.find((x) => x.name === k);
      if (!f) return `Sample row ${i + 1} has a value for the unknown field ${k}.`;
      if (v !== null && typeof v !== f.type)
        return `Sample row ${i + 1}: ${k} should be a ${f.type}.`;
    }
  return null;
}

/** Reads `itemsPath` (a dot path) out of a parsed JSON response; the array found there, or null. */
export function itemsAt(json: unknown, itemsPath: string): unknown[] | null {
  let cur: unknown = json;
  for (const key of itemsPath ? itemsPath.split(".") : []) {
    if (cur === null || typeof cur !== "object" || Array.isArray(cur)) return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  return Array.isArray(cur) ? cur : null;
}

const isIdent = (k: string) => identProblem(k) === null;

/** Fields guessed from the first item of a pasted response: top-level string, number and boolean keys. */
export function inferFields(json: unknown, itemsPath: string): CollectionField[] {
  const first = itemsAt(json, itemsPath)?.[0];
  if (first === null || typeof first !== "object" || Array.isArray(first)) return [];
  return Object.entries(first as Record<string, unknown>).flatMap(([name, v]) =>
    isIdent(name) && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")
      ? [{ name, type: typeof v as CollectionField["type"] }]
      : [],
  );
}

/** Rows of a response reduced to the declared fields (a missing or mistyped value becomes the field's zero). */
export function rowsFromJson(
  json: unknown,
  itemsPath: string,
  fields: readonly CollectionField[],
): Record<string, PropValue>[] {
  return (itemsAt(json, itemsPath) ?? []).map((it) => {
    const o = it !== null && typeof it === "object" ? (it as Record<string, unknown>) : {};
    return Object.fromEntries(
      fields.map((f) => [
        f.name,
        typeof o[f.name] === f.type ? (o[f.name] as PropValue) : zeroFor(f.type),
      ]),
    );
  });
}

/** `baseUrl` + `path`, without doubled slashes. */
export const dataSourceUrl = (d: Pick<DataSource, "baseUrl" | "path">): string =>
  d.baseUrl.replace(/\/+$/, "") + d.path;
