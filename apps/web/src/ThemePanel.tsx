import {
  COLOR_ROLES,
  type ColorRole,
  contrastIssues,
  darkKey,
  ELEVATION_RANGE,
  FONT_FAMILIES,
  FONT_LABELS,
  isHex,
  RADIUS_RANGE,
  ROLE_LABELS,
  resolveColor,
  resolveElevation,
  resolveFontFamily,
  resolveRadius,
  resolveSpacing,
  resolveTextScale,
  SPACING_RANGE,
  TEXT_SCALE_RANGE,
  THEME_PRESETS,
} from "@pocketloom/ppm";
import { Button, InspectorSection, Select } from "@pocketloom/ui";
import { useEffect, useRef, useState } from "react";
import { useEditor } from "./store";

/** One colour: a swatch picker plus a hex field. Commits on change/blur/Enter, never per drag tick. */
function ColorField({
  label,
  value,
  explicit,
  onCommit,
}: {
  label: string;
  value: string;
  explicit: boolean;
  onCommit: (hex: string | undefined) => void;
}) {
  const [draft, setDraft] = useState(value);
  const swatch = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(value), [value]);
  const commit = (v: string) => {
    const hex = v.startsWith("#") ? v : `#${v}`;
    if (isHex(hex)) {
      if (hex.toUpperCase() !== value) onCommit(hex.toUpperCase());
    } else setDraft(value);
  };
  // A native `change` fires when the picker closes; React's onChange would fire on every drag.
  useEffect(() => {
    const el = swatch.current;
    if (!el) return;
    const h = () => commit(el.value);
    el.addEventListener("change", h);
    return () => el.removeEventListener("change", h);
  });
  return (
    <div className="color-field">
      <input
        ref={swatch}
        type="color"
        aria-label={`${label} picker`}
        value={isHex(draft) ? draft.toLowerCase() : value.toLowerCase()}
        onChange={(e) => setDraft(e.target.value.toUpperCase())}
      />
      <input
        className="pl-input"
        aria-label={label}
        value={draft}
        maxLength={7}
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)}
      />
      {explicit && (
        <button
          type="button"
          className="pl-btn pl-icon-btn"
          aria-label={`Reset ${label}`}
          title="Reset to default"
          onClick={() => onCommit(undefined)}
        >
          ↺
        </button>
      )}
    </div>
  );
}

export function ThemePanel() {
  const doc = useEditor((s) => s.doc);
  const run = useEditor((s) => s.run);
  const mode = useEditor((s) => s.previewMode);
  const setMode = useEditor((s) => s.setPreviewMode);
  const { tokens } = doc.theme;
  const issues = contrastIssues(tokens);
  const setToken = (key: string, value: string | undefined) =>
    run({ type: "setThemeToken", key, value });
  // One undoable step for multi-token changes.
  const replaceTheme = (theme: typeof doc.theme) =>
    run({ type: "restore", doc: { ...doc, theme } });
  const radius = resolveRadius(tokens);
  const fontFamily = resolveFontFamily(tokens);
  const textScale = resolveTextScale(tokens);
  const spacing = resolveSpacing(tokens);
  const elevation = resolveElevation(tokens);
  return (
    <div data-testid="theme-panel">
      <InspectorSection title="Theme">
        <Select
          label="Preset"
          value=""
          options={["", ...Object.keys(THEME_PRESETS)]}
          onChange={(k) => {
            const p = THEME_PRESETS[k];
            if (p) replaceTheme({ ...doc.theme, tokens: { ...p.tokens } });
          }}
        />
        <Select
          label="Platform style"
          value={doc.theme.platformStyle}
          options={["material", "cupertino", "neutral"]}
          onChange={(v) =>
            replaceTheme({ ...doc.theme, platformStyle: v as typeof doc.theme.platformStyle })
          }
        />
        <fieldset className="mode-switch">
          <legend>Preview mode</legend>
          {(["light", "dark"] as const).map((m) => (
            <Button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {m === "light" ? "Light" : "Dark"}
            </Button>
          ))}
        </fieldset>
      </InspectorSection>
      <InspectorSection title={`Colors · ${mode}`}>
        {COLOR_ROLES.map((role: ColorRole) => {
          const key = mode === "dark" ? darkKey(role) : role;
          return (
            <div key={role} className="field">
              {ROLE_LABELS[role]}
              <ColorField
                label={`${ROLE_LABELS[role]} (${mode})`}
                value={resolveColor(tokens, role, mode)}
                explicit={isHex(tokens[key])}
                onCommit={(hex) => setToken(key, hex)}
              />
            </div>
          );
        })}
      </InspectorSection>
      <InspectorSection title="Shape">
        <label className="field">
          Corner radius: {radius}dp
          <input
            type="range"
            min={RADIUS_RANGE.min}
            max={RADIUS_RANGE.max}
            value={radius}
            aria-label="Corner radius"
            onChange={(e) => setToken("radius", e.target.value)}
          />
        </label>
      </InspectorSection>
      <InspectorSection title="Typography">
        <label className="field">
          Font
          <select
            className="pl-input"
            value={fontFamily}
            onChange={(e) => setToken("fontFamily", e.target.value)}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>
                {FONT_LABELS[f]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Text size: {Math.round(textScale * 100)}%
          <input
            type="range"
            min={TEXT_SCALE_RANGE.min}
            max={TEXT_SCALE_RANGE.max}
            step={TEXT_SCALE_RANGE.step}
            value={textScale}
            aria-label="Text size"
            onChange={(e) => setToken("textScale", e.target.value)}
          />
        </label>
      </InspectorSection>
      <InspectorSection title="Spacing and depth">
        <label className="field">
          Spacing: {Math.round(spacing * 100)}%
          <input
            type="range"
            min={SPACING_RANGE.min}
            max={SPACING_RANGE.max}
            step={SPACING_RANGE.step}
            value={spacing}
            aria-label="Spacing"
            onChange={(e) => setToken("spacing", e.target.value)}
          />
        </label>
        <label className="field">
          Card elevation: {elevation}dp
          <input
            type="range"
            min={ELEVATION_RANGE.min}
            max={ELEVATION_RANGE.max}
            value={elevation}
            aria-label="Card elevation"
            onChange={(e) => setToken("elevation", e.target.value)}
          />
        </label>
      </InspectorSection>
      <InspectorSection title={`Accessibility (${issues.length})`}>
        {issues.length === 0 ? (
          <p className="muted" data-testid="contrast-ok">
            All text colours meet WCAG AA (4.5:1) in light and dark.
          </p>
        ) : (
          <ul className="lint" data-testid="contrast-issues">
            {issues.map((i) => (
              <li key={`${i.mode}${i.fg}`} data-severity="warning">
                {ROLE_LABELS[i.fg]} on {ROLE_LABELS[i.bg].toLowerCase()} ({i.mode}): {i.ratio}:1,
                needs 4.5:1
              </li>
            ))}
          </ul>
        )}
      </InspectorSection>
    </div>
  );
}
