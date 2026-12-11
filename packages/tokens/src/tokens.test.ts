import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { colorTokens } from "./index";

const css = readFileSync(new URL("./pocketloom.css", import.meta.url), "utf8");
const block = (sel: string) => {
  const i = css.indexOf(sel);
  return css.slice(css.indexOf("{", i) + 1, css.indexOf("\n}", i));
};
const names = (b: string) => new Set([...b.matchAll(/--([a-z0-9-]+):/g)].map((m) => m[1]!));

describe("design tokens", () => {
  const light = names(block('[data-theme="light"]'));
  const dark = names(block('[data-theme="dark"]'));
  it("defines every typed colour token in light mode", () => {
    for (const t of colorTokens) expect(light.has(t), t).toBe(true);
  });
  it("dark mode only overrides tokens that exist in light mode", () => {
    for (const t of dark) expect(light.has(t), t).toBe(true);
  });
  it("dark mode overrides all core surface and text tokens", () => {
    for (const t of ["bg", "bg-sunk", "sf", "tx", "pri", "thr", "err"])
      expect(dark.has(t), t).toBe(true);
  });
  it("has a compact density override and layer B presets", () => {
    expect(css).toContain('[data-density="compact"]');
    for (const p of ["fitly", "bento", "harbor"]) expect(css).toContain(`[data-ut="${p}"]`);
  });
  it("keeps the focus ring themed", () => expect(css).toContain(":focus-visible"));
});
