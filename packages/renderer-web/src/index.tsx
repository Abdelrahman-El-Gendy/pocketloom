import { getSpec } from "@pocketloom/component-specs";
import { displayText, isItemVar, itemVars, routeVars, type StateVar } from "@pocketloom/expression";
import {
  type Collection,
  type PpmNode,
  type Project,
  resolveTheme,
  rowSets,
  type Screen,
  type ThemeMode,
} from "@pocketloom/ppm";
import type { CSSProperties, ReactNode } from "react";
import { memo } from "react";

export type PlatformStyle = "material" | "cupertino" | "neutral";
/** Platform fonts for the user's app (design system: never the chrome's fonts). */
/** A length scaled by the theme's spacing token (set as a CSS variable on the screen). */
const sp = (px: number) => `calc(${px}px * var(--ppm-spacing, 1))`;

const FONT_STACKS = {
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
} as const;

export const PLATFORM_FONT =
  '-apple-system, "SF Pro Text", Roboto, "Segoe UI", system-ui, sans-serif';
export const DEVICE = { width: 390, height: 844, safeTop: 47, safeBottom: 34 } as const;

const s = (v: unknown, d = ""): string => (typeof v === "string" ? v : v == null ? d : String(v));
const n = (v: unknown, d = 0): number => (typeof v === "number" ? v : d);

export type ItemValues = Record<string, string | number | boolean | null>;

export interface RenderCtx {
  platform: PlatformStyle;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Run mode: tapping a node with actions reports `(nodeId, event)` instead of selecting it. */
  onEvent?: (id: string, event: string, item?: ItemValues) => void;
  /** Inside a repeated list row: that row's values, passed along with events so actions can read `$item`. */
  item?: ItemValues;
  /** Editor mode: nodes are draggable and empty containers show a drop area. */
  editing?: boolean;
  /** Declared state, so `=expression` props show their value for the initial state. */
  vars?: readonly StateVar[];
  /** Which half of the user theme to render (default light). */
  mode?: ThemeMode;
  /** Mock data sets: a `List` whose `source` names one repeats its first child once per row. */
  collections?: readonly Collection[];
  /**
   * What each REST data source is doing right now (the simulator sets it). A `List` bound to one that is
   * not `ready` shows that state instead of rows; absent (the editor canvas) it shows the sample rows.
   */
  dataStatus?: Readonly<Record<string, "loading" | "error" | "empty" | "ready">>;
  /**
   * Run mode: the typed text, error and validity of every form field (the simulator sets it). Fields are
   * keyed `<form>.<field>`. Absent (the editor canvas), inputs are read-only and nothing is validated.
   */
  forms?: {
    fields: Readonly<Record<string, { value: string; error: string; shown: boolean }>>;
    valid: Readonly<Record<string, boolean>>;
    onField: (form: string, field: string, value: string) => void;
  };
  /** Set while drawing the children of a `Form`: its key. */
  formKey?: string;
  /** Where a drag would land: highlights the container and shows an insertion line. */
  drop?: { parentId: string; index: number } | null;
}

const DropLine = ({ row }: { row: boolean }) => (
  <div
    aria-hidden="true"
    data-drop-indicator
    style={{
      flex: "none",
      alignSelf: "stretch",
      background: "var(--pri, #4f46e5)",
      borderRadius: 1,
      ...(row ? { width: 2 } : { height: 2 }),
    }}
  />
);

/** Context for repeated rows after the first: read-only, so one template is not editable many times. */
const frozen = (ctx: RenderCtx): RenderCtx => {
  const { onSelect: _s, onEvent: _e, editing: _d, ...rest } = ctx;
  return { ...rest, selectedId: null, drop: null };
};

/**
 * Children of a `List`. With a known `source` the first child is the row template, drawn once per
 * row with `$item.<field>` readable; in the editor an empty collection still shows one sample row.
 */
function listItems(node: PpmNode, ctx: RenderCtx): ReactNode[] {
  const source = typeof node.props.source === "string" ? node.props.source : "";
  const col = source ? ctx.collections?.find((c) => c.name === source) : undefined;
  if (!col)
    return node.children.map((c) => (
      <li key={c.id}>
        <NodeView node={c} ctx={ctx} />
      </li>
    ));
  const tpl = node.children[0];
  if (!tpl) return [];
  const status = ctx.dataStatus?.[source];
  if (status && status !== "ready")
    return [
      <li key="state" data-testid={`list-${status}`} role={status === "error" ? "alert" : "status"}>
        {status === "loading"
          ? "Loading…"
          : status === "error"
            ? "Could not load the data"
            : "Nothing here yet"}
      </li>,
    ];
  const outer = (ctx.vars ?? []).filter((v) => !isItemVar(v.name));
  const rows = col.rows.length ? col.rows : ctx.editing ? [{}] : [];
  return rows.map((row, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
    <li key={i}>
      <NodeView
        node={tpl}
        ctx={{
          ...(i === 0 || !ctx.editing ? ctx : frozen(ctx)),
          item: row,
          vars: [...outer, ...itemVars(col.fields, row)],
        }}
      />
    </li>
  ));
}

const NodeView = memo(function NodeView({
  node,
  ctx,
  isRoot = false,
}: {
  node: PpmNode;
  ctx: RenderCtx;
  isRoot?: boolean;
}) {
  const p = node.props;
  const spec = getSpec(node.type);
  const sel = ctx.selectedId === node.id;
  const dropHere = ctx.drop?.parentId === node.id;
  const emptyContainer = ctx.editing && spec.container && node.children.length === 0;
  const base: CSSProperties = {
    outline: sel
      ? "2px solid var(--sel, #d97706)"
      : dropHere
        ? "2px dashed var(--pri, #4f46e5)"
        : emptyContainer
          ? "1px dashed var(--bd-strong, #bdbdc9)"
          : undefined,
    outlineOffset: -2,
    padding: n(p.padding) ? sp(n(p.padding)) : undefined,
    ...(dropHere ? { background: "var(--drop, rgba(79,70,229,.10))" } : {}),
    ...(emptyContainer ? { minHeight: 36 } : {}),
  };
  const row = node.type === "Row";
  const withLine = (items: ReactNode[]): ReactNode[] => {
    if (!dropHere || !ctx.drop) return items;
    const out = [...items];
    out.splice(Math.min(ctx.drop.index, out.length), 0, <DropLine key="__drop" row={row} />);
    return out;
  };
  const kids: ReactNode = withLine(
    node.children.map((c) => <NodeView key={c.id} node={c} ctx={ctx} />),
  );
  const common = {
    draggable: ctx.editing === true && !isRoot,
    "data-node-id": node.id,
    "data-node-type": node.type,
    onClick: (e: { stopPropagation: () => void }) => {
      if (ctx.onEvent) {
        // Run mode: only nodes with actions react; others let the tap reach a parent that does.
        // A submit button always reacts: the simulator decides whether the form may be submitted.
        if (node.events.onClick?.length || (node.type === "Button" && p.submit === true)) {
          e.stopPropagation();
          ctx.onEvent(node.id, "onClick", ctx.item);
        }
        return;
      }
      e.stopPropagation();
      ctx.onSelect?.(node.id);
    },
  };
  const txt = (v: unknown, d = "") => displayText(s(v, d), ctx.vars ?? []);
  const radius = ctx.platform === "cupertino" ? 10 : ctx.platform === "material" ? 20 : 6;
  switch (node.type) {
    case "Column":
      return (
        <div
          {...common}
          style={{ ...base, display: "flex", flexDirection: "column", gap: sp(n(p.gap, 8)) }}
        >
          {kids}
        </div>
      );
    case "Row":
      return (
        <div
          {...common}
          style={{
            ...base,
            display: "flex",
            flexDirection: "row",
            gap: sp(n(p.gap, 8)),
            alignItems: "center",
          }}
        >
          {kids}
        </div>
      );
    case "Box":
      return (
        <div {...common} style={{ ...base, position: "relative" }}>
          {kids}
        </div>
      );
    case "Card":
      return (
        <div
          {...common}
          style={{
            ...base,
            padding: sp(n(p.padding, 12)),
            borderRadius: "var(--ppm-radius, 12px)",
            boxShadow:
              "0 calc(var(--ppm-elevation, 0) * 1px) calc(var(--ppm-elevation, 0) * 2px) rgba(0,0,0,.22)",
            background: "var(--ppm-surface,#f3f4f6)",
            color: "var(--ppm-on-surface,#111827)",
            border: "1px solid var(--ppm-outline, transparent)",
          }}
        >
          {kids}
        </div>
      );
    case "Form": {
      const key = s(p.key);
      const inner: RenderCtx = key ? { ...ctx, formKey: key } : ctx;
      return (
        <div
          {...common}
          style={{ ...base, display: "flex", flexDirection: "column", gap: sp(n(p.gap, 8)) }}
        >
          {withLine(node.children.map((c) => <NodeView key={c.id} node={c} ctx={inner} />))}
        </div>
      );
    }
    case "List":
      return (
        <ul
          {...common}
          style={{
            ...base,
            listStyle: "none",
            margin: 0,
            display: "flex",
            flexDirection: "column",
            gap: sp(n(p.gap, 8)),
          }}
        >
          {withLine(listItems(node, ctx))}
        </ul>
      );
    case "Text":
      return (
        <span
          {...common}
          style={{
            ...base,
            fontSize: `calc(${n(p.size, 16)}px * var(--ppm-text-scale, 1))`,
            color: "var(--ppm-on-background,#111827)",
          }}
        >
          {txt(p.text)}
        </span>
      );
    case "Button": {
      const v = s(p.variant, "filled");
      // Run mode: a submit button stays disabled until every field of its form is valid.
      const blocked =
        p.submit === true &&
        ctx.onEvent !== undefined &&
        ctx.formKey !== undefined &&
        ctx.forms?.valid[ctx.formKey] === false;
      return (
        <button
          type="button"
          {...common}
          disabled={blocked}
          style={{
            ...base,
            border: v === "outlined" ? "1px solid var(--ppm-primary,#4f46e5)" : "none",
            background: v === "filled" ? "var(--ppm-primary,#4f46e5)" : "transparent",
            color: v === "filled" ? "var(--ppm-on-primary,#fff)" : "var(--ppm-primary,#4f46e5)",
            padding: "10px 18px",
            borderRadius: `var(--ppm-radius-set, ${radius}px)`,
            font: "inherit",
            cursor: blocked ? "not-allowed" : "pointer",
            opacity: blocked ? 0.45 : undefined,
            alignSelf: "flex-start",
          }}
        >
          {txt(p.label)}
        </button>
      );
    }
    case "TextField": {
      const field = s(p.field);
      const live = ctx.onEvent !== undefined && ctx.forms !== undefined && ctx.formKey && field;
      const st = live ? ctx.forms?.fields[`${ctx.formKey}.${field}`] : undefined;
      const shownError = st?.shown && st.error ? st.error : "";
      const kb = s(p.keyboard, "text");
      const errId = `${node.id}-error`;
      const input = (
        <input
          {...common}
          // The canvas only shows the field; a running phone lets people type.
          {...(live && st
            ? {
                value: st.value,
                onChange: (e: { target: { value: string } }) =>
                  ctx.forms?.onField(ctx.formKey as string, field, e.target.value),
              }
            : { readOnly: ctx.onEvent === undefined, defaultValue: s(p.value) })}
          type={kb === "password" ? "password" : kb === "email" ? "email" : "text"}
          inputMode={kb === "number" ? "decimal" : undefined}
          placeholder={txt(p.placeholder)}
          aria-label={txt(p.placeholder, node.name)}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? errId : undefined}
          style={{
            ...base,
            padding: 10,
            borderRadius: "var(--ppm-radius-set, 8px)",
            border: `1px solid ${shownError ? "var(--ppm-error, #b91c1c)" : "var(--ppm-outline, #9ca3af)"}`,
            font: "inherit",
          }}
        />
      );
      if (!live) return input;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: sp(4) }}>
          {input}
          {shownError && (
            <span
              id={errId}
              role="alert"
              data-testid="field-error"
              style={{
                color: "var(--ppm-error, #b91c1c)",
                fontSize: `calc(12px * var(--ppm-text-scale, 1))`,
              }}
            >
              {shownError}
            </span>
          )}
        </div>
      );
    }
    case "Switch":
      return (
        <input
          type="checkbox"
          role="switch"
          {...common}
          checked={p.checked === true}
          aria-checked={p.checked === true}
          readOnly
          aria-label={node.name}
        />
      );
    case "TopAppBar":
      return (
        <header
          {...common}
          style={{
            ...base,
            fontWeight: 600,
            fontSize: 20,
            padding: "12px 0",
            textAlign: ctx.platform === "cupertino" ? "center" : "left",
          }}
        >
          {txt(p.title)}
        </header>
      );
    case "Spacer":
      return <div {...common} style={{ height: n(p.size, 8), width: n(p.size, 8) }} />;
    case "Divider":
      return (
        <hr {...common} style={{ border: 0, borderTop: "1px solid #d1d5db", width: "100%" }} />
      );
    case "Image":
      return (
        <div
          {...common}
          role="img"
          aria-label={s(p.alt)}
          style={{ ...base, background: "#e5e7eb", minHeight: 80 }}
        />
      );
    case "Icon":
      return (
        <span {...common} role="img" aria-label={s(p.name)} style={base}>
          ★
        </span>
      );
    case "BottomNav":
      return (
        <nav {...common} style={{ ...base, borderTop: "1px solid #d1d5db", padding: 8 }}>
          {spec.label}
        </nav>
      );
  }
});

export function themeVars(doc: Pick<Project, "theme">, mode: ThemeMode = "light"): CSSProperties {
  const { colors, radius, spacing, textScale, elevation, fontFamily } = resolveTheme(
    doc.theme.tokens,
    mode,
  );
  const v: Record<string, string> = {
    "--ppm-radius": `${radius}px`,
    "--ppm-spacing": String(spacing),
    "--ppm-text-scale": String(textScale),
    "--ppm-elevation": String(elevation),
  };
  if (fontFamily !== "system") v["--ppm-font"] = FONT_STACKS[fontFamily];
  // Only an explicit radius overrides the platform style's default corner.
  if (doc.theme.tokens.radius !== undefined) v["--ppm-radius-set"] = `${radius}px`;
  for (const [k, val] of Object.entries(colors))
    v[`--ppm-${k.replace(/([A-Z])/g, "-$1").toLowerCase()}`] = val;
  return v as CSSProperties;
}

export function DeviceFrame({
  children,
  label,
  screenId,
  background = "#fff",
  footer,
}: {
  children: ReactNode;
  /** Pinned to the bottom edge of the screen (a tab bar). */
  footer?: ReactNode;
  label?: string;
  screenId?: string;
  /** Colour behind the safe areas; ScreenView passes the theme background. */
  background?: string;
}) {
  return (
    <figure
      data-testid="device-frame"
      data-screen-id={screenId}
      aria-label={label}
      style={{
        margin: 0,
        width: DEVICE.width,
        height: DEVICE.height,
        border: "10px solid var(--bezel, #1c1c24)",
        borderRadius: 44,
        overflow: "hidden",
        background,
        boxSizing: "content-box",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          paddingTop: DEVICE.safeTop,
          paddingBottom: footer ? DEVICE.safeBottom + 64 : DEVICE.safeBottom,
          paddingInline: 16,
          overflow: "auto",
          boxSizing: "border-box",
        }}
      >
        {children}
      </div>
      {footer && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            paddingBottom: DEVICE.safeBottom,
          }}
        >
          {footer}
        </div>
      )}
    </figure>
  );
}

type ScreenProps = {
  screen: Screen;
  doc: Pick<Project, "theme"> & Partial<Pick<Project, "state" | "collections" | "dataSources">>;
  ctx: Partial<RenderCtx>;
};

/** A screen's content in the user's theme, without the phone frame (used for sheets). */
export function ScreenBody({ screen, doc, ctx }: ScreenProps) {
  const full: RenderCtx = {
    platform: ctx.platform ?? doc.theme.platformStyle,
    selectedId: ctx.selectedId ?? null,
    ...(ctx.onSelect ? { onSelect: ctx.onSelect } : {}),
    ...(ctx.onEvent ? { onEvent: ctx.onEvent } : {}),
    ...(ctx.editing ? { editing: true } : {}),
    drop: ctx.drop ?? null,
    collections:
      ctx.collections ??
      rowSets({
        collections: doc.collections ?? [],
        ...(doc.dataSources ? { dataSources: doc.dataSources } : {}),
      }),
    ...(ctx.dataStatus ? { dataStatus: ctx.dataStatus } : {}),
    ...(ctx.forms ? { forms: ctx.forms } : {}),
    vars: ctx.vars ?? [...(doc.state ?? []), ...routeVars(screen.route)],
  };
  return (
    <div
      style={{
        ...themeVars(doc, ctx.mode ?? "light"),
        minHeight: "100%",
        background: "var(--ppm-background,#fff)",
        // Layer B isolation: the user's app never inherits the editor chrome's colour or font.
        color: "var(--ppm-on-background,#111827)",
        fontFamily: `var(--ppm-font, ${PLATFORM_FONT})`,
      }}
    >
      <NodeView node={screen.root} ctx={full} isRoot />
    </div>
  );
}

export function ScreenView({ screen, doc, ctx, footer }: ScreenProps & { footer?: ReactNode }) {
  return (
    <DeviceFrame
      label={screen.name}
      screenId={screen.id}
      background={resolveTheme(doc.theme.tokens, ctx.mode ?? "light").colors.background}
      {...(footer ? { footer } : {})}
    >
      <ScreenBody screen={screen} doc={doc} ctx={ctx} />
    </DeviceFrame>
  );
}
