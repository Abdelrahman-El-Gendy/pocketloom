import { check, routeParams } from "@pocketloom/expression";
import { type Action, formsOf, type Project } from "@pocketloom/ppm";
import { useEffect, useState } from "react";
import { useEditor, useScopeVars } from "./store";

const KINDS: { value: Action["type"]; label: string }[] = [
  { value: "navigate", label: "Go to screen" },
  { value: "goBack", label: "Go back" },
  { value: "setState", label: "Set variable" },
  { value: "requestPermission", label: "Ask for permission" },
  { value: "fetch", label: "Fetch data" },
];

/** What a fetch can run afterwards: everything but another fetch. */
type FollowUp = NonNullable<Extract<Action, { type: "fetch" }>["onSuccess"]>[number];
const isFollowUp = (a: Action): a is FollowUp => a.type !== "fetch";

/** A valid starting action of `kind`: first screen, first variable, first enabled capability. */
export function makeAction(kind: Action["type"], doc: Project): Action {
  switch (kind) {
    case "navigate":
      return { type: "navigate", to: doc.screens[0]?.id ?? "" };
    case "goBack":
      return { type: "goBack" };
    case "setState":
      return { type: "setState", variable: doc.state[0]?.name ?? "", value: "" };
    case "fetch":
      return { type: "fetch", source: doc.dataSources[0]?.name ?? "" };
    case "requestPermission":
      return {
        type: "requestPermission",
        capability: doc.capabilities.find((c) => c.enabled)?.id ?? "camera",
      };
  }
}

/** Expression field that validates as you type and commits on blur/Enter (one undo step per edit). */
function ExprInput({
  label,
  value,
  onCommit,
  expect,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  expect?: "string" | "number" | "boolean" | undefined;
}) {
  const vars = useScopeVars();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const r = draft.trim() === "" ? null : check(draft, vars);
  const mismatch = r?.ok && expect && r.type !== "any" && r.type !== expect ? r.type : null;
  const msg = r && !r.ok ? r.message : mismatch ? `Expected a ${expect}, got a ${mismatch}` : null;
  return (
    <div className="expr">
      <input
        className="pl-input expr-input"
        aria-label={label}
        aria-invalid={msg ? true : undefined}
        spellCheck={false}
        value={draft}
        placeholder="$state.count + 1"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft !== value && onCommit(draft)}
        onKeyDown={(e) => e.key === "Enter" && draft !== value && onCommit(draft)}
      />
      {msg && (
        <span className="expr-error" role="alert">
          {msg}
        </span>
      )}
    </div>
  );
}

function ActionRow({
  action,
  onChange,
  onRemove,
  n,
  label = `Action ${n}`,
  nested = false,
}: {
  action: Action;
  onChange: (a: Action) => void;
  onRemove: () => void;
  n: number;
  /** Prefix of the accessible names, so nested rows stay distinguishable. */
  label?: string;
  nested?: boolean;
}) {
  const doc = useEditor((s) => s.doc);
  const caps = doc.capabilities.filter((c) => c.enabled);
  const switchKind = (kind: Action["type"]) =>
    kind !== action.type && onChange(makeAction(kind, doc));
  return (
    <li className="action-row" data-testid="action-row">
      <div className="action-head">
        <select
          className="pl-input"
          aria-label={`${label} type`}
          value={action.type}
          onChange={(e) => switchKind(e.target.value as Action["type"])}
        >
          {KINDS.filter((k) => !nested || k.value !== "fetch").map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="pl-btn pl-icon-btn"
          aria-label={`Remove ${label.toLowerCase()}`}
          onClick={onRemove}
        >
          ✕
        </button>
      </div>
      {action.type === "navigate" && (
        <>
          <select
            className="pl-input"
            aria-label={`${label} screen`}
            value={action.to}
            onChange={(e) => onChange({ type: "navigate", to: e.target.value })}
          >
            {!doc.screens.some((s) => s.id === action.to) && (
              <option value={action.to}>(missing)</option>
            )}
            {doc.screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {routeParams(doc.screens.find((s) => s.id === action.to)?.route ?? "").map((p) => (
            <ExprInput
              key={p}
              label={`${label} :${p}`}
              value={action.args?.[p] ?? ""}
              expect="string"
              onCommit={(v) => {
                const args = { ...(action.args ?? {}) };
                if (v.trim()) args[p] = v;
                else delete args[p];
                onChange({
                  type: "navigate",
                  to: action.to,
                  ...(Object.keys(args).length ? { args } : {}),
                });
              }}
            />
          ))}
        </>
      )}
      {action.type === "setState" &&
        (doc.state.length === 0 ? (
          <span className="muted">Add a variable in the State tab first.</span>
        ) : (
          <>
            <select
              className="pl-input"
              aria-label={`${label} variable`}
              value={action.variable}
              onChange={(e) => onChange({ ...action, variable: e.target.value })}
            >
              {!doc.state.some((v) => v.name === action.variable) && (
                <option value={action.variable}>{action.variable || "(choose)"}</option>
              )}
              {doc.state.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.type})
                </option>
              ))}
            </select>
            <ExprInput
              label={`${label} value`}
              value={action.value}
              expect={doc.state.find((v) => v.name === action.variable)?.type}
              onCommit={(v) => onChange({ ...action, value: v })}
            />
          </>
        ))}
      {action.type === "fetch" &&
        (doc.dataSources.length === 0 ? (
          <span className="muted">Add a REST data source in the Data tab first.</span>
        ) : (
          <>
            <select
              className="pl-input"
              aria-label={`${label} data source`}
              value={action.source}
              onChange={(e) => onChange({ ...action, source: e.target.value })}
            >
              {!doc.dataSources.some((d) => d.name === action.source) && (
                <option value={action.source}>{action.source || "(choose)"}</option>
              )}
              {doc.dataSources.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
            {formsOf(doc).length > 0 && (
              <select
                className="pl-input"
                aria-label={`${label} form to send`}
                value={action.form ?? ""}
                onChange={(e) => {
                  const { form: _drop, ...rest } = action;
                  onChange(e.target.value ? { ...rest, form: e.target.value } : rest);
                }}
              >
                <option value="">Send no form fields</option>
                {action.form !== undefined && !formsOf(doc).some((f) => f.key === action.form) && (
                  <option value={action.form}>{action.form} (missing)</option>
                )}
                {formsOf(doc).map((f) => (
                  <option key={f.key} value={f.key}>
                    Send fields of {f.key}
                  </option>
                ))}
              </select>
            )}
            {(["onSuccess", "onError"] as const).map((k) => (
              <FollowUps
                key={k}
                title={k === "onSuccess" ? "On success" : "On error"}
                label={`${label} ${k === "onSuccess" ? "success" : "error"}`}
                actions={action[k] ?? []}
                onChange={(next) => {
                  const { [k]: _drop, ...rest } = action;
                  onChange(next.length ? { ...rest, [k]: next } : rest);
                }}
              />
            ))}
          </>
        ))}
      {action.type === "requestPermission" &&
        (caps.length === 0 ? (
          <span className="muted">Enable a capability first (Camera, Location, Push).</span>
        ) : (
          <select
            className="pl-input"
            aria-label={`${label} capability`}
            value={action.capability}
            onChange={(e) => onChange({ type: "requestPermission", capability: e.target.value })}
          >
            {!caps.some((c) => c.id === action.capability) && (
              <option value={action.capability}>{action.capability} (not enabled)</option>
            )}
            {caps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}
              </option>
            ))}
          </select>
        ))}
    </li>
  );
}

/** The actions a fetch runs after it succeeds or fails. */
function FollowUps({
  title,
  label,
  actions,
  onChange,
}: {
  title: string;
  label: string;
  actions: FollowUp[];
  onChange: (next: FollowUp[]) => void;
}) {
  const doc = useEditor((s) => s.doc);
  return (
    <fieldset className="action-follow">
      <legend>{title}</legend>
      <ol className="action-list">
        {actions.map((a, i) => (
          <ActionRow
            // biome-ignore lint/suspicious/noArrayIndexKey: actions have no id; order is the identity
            key={i}
            n={i + 1}
            nested
            label={`${label} ${i + 1}`}
            action={a}
            onChange={(x) => isFollowUp(x) && onChange(actions.map((y, j) => (j === i ? x : y)))}
            onRemove={() => onChange(actions.filter((_, j) => j !== i))}
          />
        ))}
      </ol>
      <select
        className="pl-input"
        aria-label={`Add action to ${label}`}
        value=""
        onChange={(e) => {
          const k = e.target.value as Action["type"];
          const a = k ? makeAction(k, doc) : null;
          if (a && isFollowUp(a)) onChange([...actions, a]);
        }}
      >
        <option value="">+ Add action…</option>
        {KINDS.filter((k) => k.value !== "fetch").map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </select>
    </fieldset>
  );
}

/** Stable empty list: a selector must not return a fresh array each call (zustand would loop). */
const NO_ACTIONS: readonly Action[] = [];

/** Ordered actions for one event of one node; every edit is a single undoable `setEventActions`. */
export function ActionsEditor({ nodeId, event }: { nodeId: string; event: string }) {
  const actions = useEditor((s) => {
    for (const sc of s.doc.screens) {
      const find = (n: typeof sc.root): typeof sc.root | null =>
        n.id === nodeId
          ? n
          : n.children.reduce<typeof sc.root | null>((a, c) => a ?? find(c), null);
      const f = find(sc.root);
      if (f) return f.events[event] ?? NO_ACTIONS;
    }
    return NO_ACTIONS;
  });
  const run = useEditor((s) => s.run);
  const save = (next: Action[]) => run({ type: "setEventActions", nodeId, event, actions: next });
  return (
    <div data-testid={`actions-${event}`}>
      {actions.length === 0 && <p className="muted">Nothing happens yet.</p>}
      <ol className="action-list">
        {actions.map((a, i) => (
          <ActionRow
            // biome-ignore lint/suspicious/noArrayIndexKey: actions have no id; order is the identity
            key={i}
            n={i + 1}
            action={a}
            onChange={(x) => save(actions.map((y, j) => (j === i ? x : y)))}
            onRemove={() => save(actions.filter((_, j) => j !== i))}
          />
        ))}
      </ol>
      <select
        className="pl-input"
        aria-label={`Add action to ${event}`}
        value=""
        onChange={(e) => {
          const k = e.target.value as Action["type"];
          if (!k) return;
          const base = makeAction(k, useEditor.getState().doc);
          save([...actions, base]);
        }}
      >
        <option value="">+ Add action…</option>
        {KINDS.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </select>
    </div>
  );
}
