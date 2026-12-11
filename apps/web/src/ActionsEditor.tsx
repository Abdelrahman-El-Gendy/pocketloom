import { check, routeParams } from "@pocketloom/expression";
import type { Action, Project } from "@pocketloom/ppm";
import { useEffect, useState } from "react";
import { useEditor, useScopeVars } from "./store";

const KINDS: { value: Action["type"]; label: string }[] = [
  { value: "navigate", label: "Go to screen" },
  { value: "goBack", label: "Go back" },
  { value: "setState", label: "Set variable" },
  { value: "requestPermission", label: "Ask for permission" },
];

/** A valid starting action of `kind`: first screen, first variable, first enabled capability. */
export function makeAction(kind: Action["type"], doc: Project): Action {
  switch (kind) {
    case "navigate":
      return { type: "navigate", to: doc.screens[0]?.id ?? "" };
    case "goBack":
      return { type: "goBack" };
    case "setState":
      return { type: "setState", variable: doc.state[0]?.name ?? "", value: "" };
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
}: {
  action: Action;
  onChange: (a: Action) => void;
  onRemove: () => void;
  n: number;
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
          aria-label={`Action ${n} type`}
          value={action.type}
          onChange={(e) => switchKind(e.target.value as Action["type"])}
        >
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="pl-btn pl-icon-btn"
          aria-label={`Remove action ${n}`}
          onClick={onRemove}
        >
          ✕
        </button>
      </div>
      {action.type === "navigate" && (
        <>
          <select
            className="pl-input"
            aria-label={`Action ${n} screen`}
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
              label={`Action ${n} :${p}`}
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
              aria-label={`Action ${n} variable`}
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
              label={`Action ${n} value`}
              value={action.value}
              expect={doc.state.find((v) => v.name === action.variable)?.type}
              onCommit={(v) => onChange({ ...action, value: v })}
            />
          </>
        ))}
      {action.type === "requestPermission" &&
        (caps.length === 0 ? (
          <span className="muted">Enable a capability first (Camera, Location, Push).</span>
        ) : (
          <select
            className="pl-input"
            aria-label={`Action ${n} capability`}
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
