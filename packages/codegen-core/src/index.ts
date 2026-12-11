import { migrate, type Project } from "@pocketloom/ppm";

export type VFS = Map<string, string>;
export interface CodegenTarget {
  id: string;
  emit(doc: Project): VFS;
}

/** PascalCase identifier derived from a user-facing name (never from ids). */
export function pascal(name: string): string {
  const s = name
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join("");
  return /^[0-9]/.test(s) || s === "" ? `X${s}` : s;
}
export const camel = (n: string) => {
  const p = pascal(n);
  return p[0]!.toLowerCase() + p.slice(1);
};

/** Escape a string for a Kotlin string literal. */
export function kotlinString(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\$/g, "\\$").replace(/\n/g, "\\n").replace(/\r/g, "\\r")}"`;
}

/** Make names unique deterministically, in document order. */
export function uniqueName(base: string, used: Set<string>): string {
  let n = base,
    i = 2;
  while (used.has(n)) n = `${base}${i++}`;
  used.add(n);
  return n;
}

export function generate(target: CodegenTarget, input: unknown): VFS {
  const doc = migrate(input); // validate + normalize
  const out = target.emit(doc);
  const sorted: VFS = new Map();
  for (const k of [...out.keys()].sort())
    sorted.set(
      k,
      out
        .get(k)!
        .replace(/[ \t]+$/gm, "")
        .replace(/\n*$/, "\n"),
    );
  return sorted;
}
export * from "./zip";
