import { getSpec } from "@pocketloom/component-specs";
import { bindingSource, check, displayText, isBinding } from "@pocketloom/expression";
import { findNode } from "@pocketloom/ppm-commands";
import { InspectorSection, NumberField, Select } from "@pocketloom/ui";
import { ActionsEditor } from "./ActionsEditor";
import { useEditor, useScopeVars } from "./store";

/** Text prop: a literal, or an `=expression` bound to state with live validation and preview. */
function TextProp({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const vars = useScopeVars();
  const bound = isBinding(value);
  const r = bound ? check(bindingSource(value), vars) : null;
  return (
    <div className="field">
      <label>
        {label}
        <input
          className="pl-input"
          aria-invalid={r && !r.ok ? true : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {r && !r.ok && (
        <span className="expr-error" role="alert">
          {r.message}
        </span>
      )}
      {r?.ok && (
        <span className="expr-preview" data-testid="binding-preview">
          = {displayText(value, vars)}
        </span>
      )}
    </div>
  );
}

/** TextField props that describe how a form field is checked: shown under their own heading. */
const VALIDATION = new Set([
  "required",
  "email",
  "minLength",
  "maxLength",
  "min",
  "max",
  "pattern",
  "message",
  "rule",
  "ruleMessage",
]);
const isValidation = (type: string, key: string) => type === "TextField" && VALIDATION.has(key);

export function Inspector() {
  const doc = useEditor((s) => s.doc);
  const selectedId = useEditor((s) => s.selectedId);
  const run = useEditor((s) => s.run);
  const found = selectedId ? findNode(doc, selectedId) : null;
  if (!found)
    return (
      <aside className="inspector" aria-label="Inspector">
        <p className="muted pad">Select a node to edit its properties.</p>
      </aside>
    );
  const { node } = found;
  const spec = getSpec(node.type);
  const set = (key: string, value: string | number | boolean) =>
    run({ type: "setProp", nodeId: node.id, key, value });
  const renderProp = (p: (typeof spec.props)[number]) => {
    const v = node.props[p.key];
    if (p.control === "number")
      return (
        <NumberField
          key={p.key}
          label={p.label}
          value={typeof v === "number" ? v : Number(p.default ?? 0)}
          onChange={(n) => set(p.key, n)}
          min={0}
        />
      );
    if (p.control === "boolean")
      return (
        <label key={p.key} className="field row">
          <input
            type="checkbox"
            checked={v === true}
            onChange={(e) => set(p.key, e.target.checked)}
          />
          {p.label}
        </label>
      );
    if (p.control === "select")
      return (
        <Select
          key={p.key}
          label={p.label}
          value={String(v ?? p.default ?? "")}
          options={p.options ?? []}
          onChange={(x) => set(p.key, x)}
        />
      );
    if (node.type === "List" && p.key === "source")
      return (
        <label key={p.key} className="field">
          {p.label}
          <select
            className="pl-input"
            value={typeof v === "string" ? v : ""}
            onChange={(e) => set(p.key, e.target.value)}
          >
            <option value="">None (plain stack)</option>
            {doc.collections.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
            {doc.dataSources.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name} (REST)
              </option>
            ))}
          </select>
          {doc.collections.length + doc.dataSources.length === 0 && (
            <span className="muted">Add a collection or data source on the Data tab first.</span>
          )}
        </label>
      );
    return (
      <TextProp
        key={p.key}
        label={p.label}
        value={typeof v === "string" ? v : ""}
        onChange={(x) => set(p.key, x)}
      />
    );
  };
  return (
    <aside className="inspector" aria-label="Inspector" data-testid="inspector">
      <InspectorSection title={`${spec.label}`}>
        <label className="field">
          Name
          <input
            className="pl-input"
            value={node.name}
            onChange={(e) =>
              e.target.value && run({ type: "renameNode", nodeId: node.id, name: e.target.value })
            }
          />
        </label>
      </InspectorSection>
      <InspectorSection title="Properties">
        {spec.props.filter((p) => !isValidation(node.type, p.key)).map(renderProp)}
        {spec.props.length === 0 && <span className="muted">No properties.</span>}
      </InspectorSection>
      {node.type === "TextField" && (
        <InspectorSection title="Validation">
          {spec.props.filter((p) => isValidation(node.type, p.key)).map(renderProp)}
        </InspectorSection>
      )}
      {spec.events.map((ev) => (
        <InspectorSection key={ev} title={`Event: ${ev}`}>
          <ActionsEditor nodeId={node.id} event={ev} />
        </InspectorSection>
      ))}
    </aside>
  );
}
