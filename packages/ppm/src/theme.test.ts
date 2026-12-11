import { describe, expect, it } from "vitest";
import {
  COLOR_ROLES,
  contrastIssues,
  contrastRatio,
  isHex,
  resolveColor,
  resolveRadius,
  resolveTheme,
  THEME_PRESETS,
} from "./theme";

describe("theme resolution", () => {
  it("light uses explicit tokens, falls back to defaults; dark falls back to dark defaults", () => {
    const t = { primary: "#0f766e" };
    expect(resolveColor(t, "primary", "light")).toBe("#0F766E");
    expect(resolveColor(t, "primary", "dark")).toBe("#A3A9FB");
    expect(resolveColor({ ...t, "dark.primary": "#5eead4" }, "primary", "dark")).toBe("#5EEAD4");
  });
  it("ignores invalid colour values", () => {
    expect(resolveColor({ primary: "red" }, "primary", "light")).toBe("#4F46E5");
    expect(isHex("#12345")).toBe(false);
  });
  it("clamps and defaults the radius", () => {
    expect(resolveRadius({})).toBe(12);
    expect(resolveRadius({ radius: "99" })).toBe(28);
    expect(resolveRadius({ radius: "-4" })).toBe(0);
    expect(resolveRadius({ radius: "abc" })).toBe(12);
  });
  it("resolveTheme returns every role", () => {
    expect(Object.keys(resolveTheme({}, "dark").colors).sort()).toEqual([...COLOR_ROLES].sort());
  });
});

describe("contrast", () => {
  it("matches known WCAG values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 1);
  });
  it("flags unreadable pairs per mode", () => {
    const issues = contrastIssues({ onPrimary: "#EEEEEE", primary: "#FFFFFF" });
    expect(issues.some((i) => i.mode === "light" && i.fg === "onPrimary")).toBe(true);
    expect(contrastIssues({})).toEqual([]);
  });
  it("every preset is valid hex and passes AA in both modes", () => {
    for (const [name, p] of Object.entries(THEME_PRESETS)) {
      for (const [k, v] of Object.entries(p.tokens))
        if (k !== "radius") expect(isHex(v), `${name}.${k}`).toBe(true);
      expect(contrastIssues(p.tokens), name).toEqual([]);
    }
  });
});

describe("typography, spacing and elevation tokens", () => {
  it("default to the unthemed look when absent", () => {
    const t = resolveTheme({}, "light");
    expect([t.fontFamily, t.textScale, t.spacing, t.elevation]).toEqual(["system", 1, 1, 0]);
  });
  it("read explicit values, clamp them and ignore garbage", () => {
    const t = resolveTheme(
      { fontFamily: "serif", textScale: "1.15", spacing: "9", elevation: "-3" },
      "dark",
    );
    expect([t.fontFamily, t.textScale, t.spacing, t.elevation]).toEqual(["serif", 1.15, 2, 0]);
    const bad = resolveTheme(
      { fontFamily: "Comic", textScale: "abc", spacing: "", elevation: "x" },
      "light",
    );
    expect([bad.fontFamily, bad.textScale, bad.spacing, bad.elevation]).toEqual([
      "system",
      1,
      1,
      0,
    ]);
  });
});
