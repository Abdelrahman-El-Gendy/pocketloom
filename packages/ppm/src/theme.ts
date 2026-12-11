import type { Project } from "./schema";

/**
 * User theme (Layer B). Stored in `theme.tokens` as flat string keys so no schema migration is
 * needed: a role's light value is `role`, its dark override is `dark.role`; `radius` is a number
 * of dp. Missing values fall back to the defaults below.
 */
export type ThemeMode = "light" | "dark";

export const COLOR_ROLES = [
  "primary",
  "onPrimary",
  "background",
  "onBackground",
  "surface",
  "onSurface",
  "outline",
  "error",
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

export const ROLE_LABELS: Record<ColorRole, string> = {
  primary: "Primary",
  onPrimary: "On primary",
  background: "Background",
  onBackground: "On background",
  surface: "Surface",
  onSurface: "On surface",
  outline: "Outline",
  error: "Error",
};

/** Text-on-fill pairs that must stay readable (WCAG AA, 4.5:1). */
export const CONTRAST_PAIRS: { fg: ColorRole; bg: ColorRole }[] = [
  { fg: "onPrimary", bg: "primary" },
  { fg: "onBackground", bg: "background" },
  { fg: "onSurface", bg: "surface" },
];

export const DEFAULT_RADIUS = 12;

/** Typography, spacing and elevation tokens. Each is optional; the defaults reproduce the unthemed look. */
export const FONT_FAMILIES = ["system", "serif", "mono"] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];
export const FONT_LABELS: Record<FontFamily, string> = {
  system: "System",
  serif: "Serif",
  mono: "Monospace",
};
/** `textScale` multiplies every Text size, `spacing` every gap and padding. */
export const TEXT_SCALE_RANGE = { min: 0.8, max: 1.4, step: 0.05, default: 1 } as const;
export const SPACING_RANGE = { min: 0.5, max: 2, step: 0.25, default: 1 } as const;
/** Card elevation in dp. */
export const ELEVATION_RANGE = { min: 0, max: 12, default: 0 } as const;
export const RADIUS_RANGE = { min: 0, max: 28 } as const;

const LIGHT_DEFAULTS: Record<ColorRole, string> = {
  primary: "#4F46E5",
  onPrimary: "#FFFFFF",
  background: "#FFFFFF",
  onBackground: "#111827",
  surface: "#F3F4F6",
  onSurface: "#111827",
  outline: "#C9CDD6",
  error: "#B91C1C",
};
const DARK_DEFAULTS: Record<ColorRole, string> = {
  primary: "#A3A9FB",
  onPrimary: "#0F1030",
  background: "#0F1115",
  onBackground: "#E5E7EB",
  surface: "#1A1D24",
  onSurface: "#E5E7EB",
  outline: "#3A3F4B",
  error: "#F87171",
};
export const defaultsFor = (mode: ThemeMode): Record<ColorRole, string> =>
  mode === "dark" ? DARK_DEFAULTS : LIGHT_DEFAULTS;

export const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);
export const darkKey = (role: ColorRole) => `dark.${role}`;

type Tokens = Project["theme"]["tokens"];

/** The effective colour of `role` in `mode`: explicit token, else (dark only) the dark default. */
export function resolveColor(tokens: Tokens, role: ColorRole, mode: ThemeMode): string {
  const explicit = mode === "dark" ? tokens[darkKey(role)] : tokens[role];
  if (isHex(explicit)) return explicit.toUpperCase();
  return defaultsFor(mode)[role];
}

export function resolveRadius(tokens: Tokens): number {
  const n = Number(tokens.radius);
  if (!Number.isFinite(n)) return DEFAULT_RADIUS;
  return Math.min(RADIUS_RANGE.max, Math.max(RADIUS_RANGE.min, Math.round(n)));
}

export function resolveFontFamily(tokens: Tokens): FontFamily {
  return (FONT_FAMILIES as readonly string[]).includes(tokens.fontFamily as string)
    ? (tokens.fontFamily as FontFamily)
    : "system";
}

const clampTo = (
  raw: unknown,
  r: { min: number; max: number; default: number },
  decimals: number,
): number => {
  const n = Number(raw);
  if (raw === undefined || raw === "" || !Number.isFinite(n)) return r.default;
  const k = 10 ** decimals;
  return Math.round(Math.min(r.max, Math.max(r.min, n)) * k) / k;
};
export const resolveTextScale = (t: Tokens) => clampTo(t.textScale, TEXT_SCALE_RANGE, 2);
export const resolveSpacing = (t: Tokens) => clampTo(t.spacing, SPACING_RANGE, 2);
export const resolveElevation = (t: Tokens) => clampTo(t.elevation, ELEVATION_RANGE, 0);

export function resolveTheme(tokens: Tokens, mode: ThemeMode) {
  const colors = {} as Record<ColorRole, string>;
  for (const r of COLOR_ROLES) colors[r] = resolveColor(tokens, r, mode);
  return {
    colors,
    radius: resolveRadius(tokens),
    fontFamily: resolveFontFamily(tokens),
    textScale: resolveTextScale(tokens),
    spacing: resolveSpacing(tokens),
    elevation: resolveElevation(tokens),
  };
}

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}
/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ContrastIssue {
  mode: ThemeMode;
  fg: ColorRole;
  bg: ColorRole;
  ratio: number;
}
export function contrastIssues(tokens: Tokens, min = 4.5): ContrastIssue[] {
  const out: ContrastIssue[] = [];
  for (const mode of ["light", "dark"] as const)
    for (const { fg, bg } of CONTRAST_PAIRS) {
      const ratio = contrastRatio(resolveColor(tokens, fg, mode), resolveColor(tokens, bg, mode));
      if (ratio < min) out.push({ mode, fg, bg, ratio: Math.round(ratio * 100) / 100 });
    }
  return out;
}

/** Presets from the design system's Layer B (fitly / bento / harbor), as theme tokens. */
export const THEME_PRESETS: Record<string, { label: string; tokens: Record<string, string> }> = {
  fitly: {
    label: "Fitly",
    tokens: {
      primary: "#0F766E",
      onPrimary: "#FFFFFF",
      background: "#FFFFFF",
      onBackground: "#111827",
      surface: "#F1F5F4",
      onSurface: "#111827",
      outline: "#C4CFCC",
      error: "#B91C1C",
      radius: "12",
      "dark.primary": "#5EEAD4",
      "dark.onPrimary": "#042F2E",
      "dark.background": "#0F1514",
      "dark.onBackground": "#E6EDEB",
      "dark.surface": "#1A2321",
      "dark.onSurface": "#E6EDEB",
      "dark.outline": "#33413E",
      "dark.error": "#F87171",
    },
  },
  bento: {
    label: "Bento",
    tokens: {
      primary: "#C2410C",
      onPrimary: "#FFFFFF",
      background: "#FFFFFF",
      onBackground: "#1C1917",
      surface: "#FAF5F2",
      onSurface: "#1C1917",
      outline: "#D6CFC9",
      error: "#B91C1C",
      radius: "16",
      "dark.primary": "#FDBA74",
      "dark.onPrimary": "#431407",
      "dark.background": "#161210",
      "dark.onBackground": "#F0EBE7",
      "dark.surface": "#221B18",
      "dark.onSurface": "#F0EBE7",
      "dark.outline": "#3F3430",
      "dark.error": "#F87171",
    },
  },
  harbor: {
    label: "Harbor",
    tokens: {
      primary: "#1D4ED8",
      onPrimary: "#FFFFFF",
      background: "#FFFFFF",
      onBackground: "#0F172A",
      surface: "#F3F5F9",
      onSurface: "#0F172A",
      outline: "#CBD2DC",
      error: "#B91C1C",
      radius: "8",
      "dark.primary": "#93C5FD",
      "dark.onPrimary": "#0B1B3F",
      "dark.background": "#0E1320",
      "dark.onBackground": "#E5EAF3",
      "dark.surface": "#18202F",
      "dark.onSurface": "#E5EAF3",
      "dark.outline": "#2C3648",
      "dark.error": "#F87171",
    },
  },
};
