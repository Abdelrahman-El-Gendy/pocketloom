import { readFileSync, writeFileSync } from "node:fs";

type T = {
  light: Record<string, string>;
  dark: Record<string, string>;
  density: Record<string, Record<string, string>>;
};
export function toCss(t: T): string {
  const block = (sel: string, m: Record<string, string>) =>
    `${sel} {\n${Object.entries(m)
      .map(([k, v]) => `  --pl-${k}: ${v};`)
      .join("\n")}\n}\n`;
  return [
    block(':root, [data-theme="light"]', t.light),
    block('[data-theme="dark"]', t.dark),
    ...Object.entries(t.density).map(([n, m]) => block(`[data-density="${n}"]`, m)),
  ].join("\n");
}
if (process.argv[1]?.endsWith("build.ts")) {
  const t = JSON.parse(readFileSync(new URL("./tokens.json", import.meta.url), "utf8")) as T;
  writeFileSync(new URL("./tokens.css", import.meta.url), toCss(t));
}
