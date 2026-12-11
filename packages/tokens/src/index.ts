/** Layer A (editor chrome) token names, as CSS custom properties from pocketloom.css. */
export const colorTokens = [
  "bg",
  "bg-sunk",
  "sf",
  "sf-2",
  "bd",
  "bd-strong",
  "tx",
  "tx-2",
  "tx-3",
  "pri",
  "pri-hover",
  "pri-tint",
  "pri-tint-2",
  "thr",
  "thr-tx",
  "thr-tint",
  "ok",
  "ok-tint",
  "warn",
  "warn-tint",
  "err",
  "err-tint",
  "info",
  "info-tint",
  "focus",
] as const;
export type ColorToken = (typeof colorTokens)[number];
export const cssVar = (name: ColorToken | string): string => `var(--${name})`;

export type ThemeMode = "light" | "dark";
export type Density = "comfortable" | "compact";

/** Applies mode and density to <html>, the elements the token sheet selects on. */
export function applyChrome(root: HTMLElement, mode: ThemeMode, density: Density): void {
  root.setAttribute("data-theme", mode);
  root.setAttribute("data-density", density);
}
