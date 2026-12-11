import { generate } from "@pocketloom/codegen-core";
import { fitly, THEME_PRESETS } from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { composeTarget } from "./index";

const files = () => generate(composeTarget, fitly);
describe("codegen-compose", () => {
  it("is deterministic", () => expect([...files()]).toEqual([...files()]));
  it("emits screen + viewmodel per screen", () => {
    const k = [...files().keys()];
    for (const n of ["Home", "Workout", "Stats", "Profile", "Settings"]) {
      expect(k.some((f) => f.endsWith(`screens/${n}Screen.kt`))).toBe(true);
      expect(k.some((f) => f.endsWith(`viewmodel/${n}ViewModel.kt`))).toBe(true);
    }
  });
  it("has no Pocketloom runtime dependency and no secrets", () => {
    for (const [k, c] of files()) {
      if (k === "README.md") continue;
      expect(c.toLowerCase()).not.toContain("pocketloom");
      expect(c).not.toMatch(/api[_-]?key|secret|password/i);
    }
  });
  it("escapes strings", () => {
    const d = structuredClone(fitly);
    d.screens[0]!.root.children[1]!.props.text = 'x"$y';
    const home = [...generate(composeTarget, d)].find(([k]) => k.endsWith("HomeScreen.kt"))![1];
    expect(home).toContain('"x\\"\\$y"');
  });
  it("adds permission entries to the manifest", () => {
    expect(files().get("androidApp/src/main/AndroidManifest.xml")).toContain("POST_NOTIFICATIONS");
  });
  it("matches golden Home screen", () => {
    expect([...files()].find(([k]) => k.endsWith("HomeScreen.kt"))![1]).toMatchSnapshot();
  });

  const themeKt = (doc = fitly) =>
    [...generate(composeTarget, doc)].find(([k]) => k.endsWith("Theme.kt"))![1];
  it("Theme.kt matches the golden snapshot", () => expect(themeKt()).toMatchSnapshot());
  it("emits a dark scheme, shapes, and follows the system setting", () => {
    const t = themeKt();
    expect(t).toContain("darkColorScheme(");
    expect(t).toContain("isSystemInDarkTheme()");
    expect(t).toContain("RoundedCornerShape(12.dp)");
  });
  it("applies a preset's light and dark colours and radius", () => {
    const doc = structuredClone(fitly);
    doc.theme.tokens = { ...THEME_PRESETS.harbor!.tokens };
    const t = themeKt(doc);
    expect(t).toContain("primary = Color(0xFF1D4ED8)");
    expect(t).toContain("primary = Color(0xFF93C5FD)");
    expect(t).toContain("RoundedCornerShape(8.dp)");
  });
  it("ignores malformed colours instead of emitting broken Kotlin", () => {
    const doc = structuredClone(fitly);
    doc.theme.tokens = { primary: "red); evil(", radius: "NaN" };
    const t = themeKt(doc);
    expect(t).not.toContain("evil");
    expect(t).toContain("primary = Color(0xFF4F46E5)");
  });
});
