import { expect, it } from "vitest";
import { toCss } from "./build";
import tokens from "./tokens.json";

it("emits css variables for light, dark and density", () => {
  const css = toCss(tokens);
  expect(css).toContain("--pl-accent: #4f46e5");
  expect(css).toContain('[data-theme="dark"]');
  expect(css).toContain('[data-density="compact"]');
});
it("dark defines every light token", () =>
  expect(Object.keys(tokens.dark)).toEqual(Object.keys(tokens.light)));
