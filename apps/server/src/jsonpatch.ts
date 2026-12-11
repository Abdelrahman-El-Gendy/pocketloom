export interface PatchOp { op: "add" | "remove" | "replace"; path: string; value?: unknown }
export class PatchError extends Error {}

const unesc = (s: string) => s.replace(/~1/g, "/").replace(/~0/g, "~");
const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);

/** Applies add/remove/replace ops to a deep clone. Throws PatchError on any invalid op. */
export function applyPatch<T>(doc: T, ops: PatchOp[]): T {
  let root: any = structuredClone(doc);
  for (const op of ops) {
    if (op.path === "") {
      if (op.op !== "replace") throw new PatchError("Only replace is allowed on the root");
      root = structuredClone(op.value); continue;
    }
    if (!op.path.startsWith("/")) throw new PatchError(`Bad path ${op.path}`);
    const parts = op.path.slice(1).split("/").map(unesc);
    if (parts.some((p) => FORBIDDEN.has(p))) throw new PatchError("Forbidden path segment");
    let cur: any = root;
    for (const p of parts.slice(0, -1)) {
      if (cur === null || typeof cur !== "object" || !(p in cur)) throw new PatchError(`Path not found: ${op.path}`);
      cur = cur[p];
    }
    if (cur === null || typeof cur !== "object") throw new PatchError(`Path not found: ${op.path}`);
    const key = parts[parts.length - 1]!;
    if (Array.isArray(cur)) {
      const idx = key === "-" ? cur.length : Number(key);
      if (!Number.isInteger(idx) || idx < 0 || idx > cur.length) throw new PatchError(`Bad index in ${op.path}`);
      if (op.op === "add") cur.splice(idx, 0, structuredClone(op.value));
      else if (idx >= cur.length) throw new PatchError(`Index out of range in ${op.path}`);
      else if (op.op === "remove") cur.splice(idx, 1);
      else cur[idx] = structuredClone(op.value);
    } else {
      if (op.op === "remove") { if (!(key in cur)) throw new PatchError(`Missing ${op.path}`); delete cur[key]; }
      else { if (op.op === "replace" && !(key in cur)) throw new PatchError(`Missing ${op.path}`); cur[key] = structuredClone(op.value); }
    }
  }
  return root as T;
}
