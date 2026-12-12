let counter = 0;
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
/** Stable prefixed id, e.g. nd_k3j9x0a1. Deterministic generators can be injected in tests. */
export function newId(prefix: "scr" | "nd" | "edge" | "nav" | "col" | "ds"): string {
  counter += 1;
  let r = "";
  for (let i = 0; i < 8; i++) r += ALPHABET[Math.floor(Math.random() * 36)];
  return `${prefix}_${r}${counter.toString(36)}`;
}
