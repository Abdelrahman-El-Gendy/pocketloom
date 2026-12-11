import { variableNameProblem } from "@pocketloom/expression";
import { Button, InspectorSection } from "@pocketloom/ui";
import { useState } from "react";
import { useEditor } from "./store";

type VarType = "string" | "number" | "boolean";
const TYPES: VarType[] = ["string", "number", "boolean"];

function InitialEditor({
  name,
  type,
  initial,
}: {
  name: string;
  type: VarType;
  initial: string | number | boolean | null;
}) {
  const run = useEditor((s) => s.run);
  const label = `Initial value of ${name}`;
  const [draft, setDraft] = useState(initial === null ? "" : String(initial));
  if (type === "boolean")
    return (
      <input
        type="checkbox"
        aria-label={label}
        checked={initial === true}
        onChange={(e) => run({ type: "updateVariable", name, initial: e.target.checked })}
      />
    );
  const commit = () => {
    if (type === "string") return void run({ type: "updateVariable", name, initial: draft });
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n))
      run({ type: "updateVariable", name, initial: n });
    else setDraft(initial === null ? "" : String(initial));
  };
  return (
    <input
      className="pl-input"
      aria-label={label}
      value={draft}
      inputMode={type === "number" ? "decimal" : undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
}

/** Project-wide state: declare variables, then bind props to them (`=…`) or set them from actions. */
export function StatePanel() {
  const state = useEditor((s) => s.doc.state);
  const run = useEditor((s) => s.run);
  const [name, setName] = useState("");
  const [type, setType] = useState<VarType>("string");
  const problem = name
    ? variableNameProblem(
        name,
        state.map((v) => v.name),
      )
    : null;
  const add = () => {
    if (!name || problem) return;
    const initial = type === "string" ? "" : type === "number" ? 0 : false;
    run({ type: "addVariable", variable: { name, type, initial } });
    setName("");
  };
  return (
    <div data-testid="state-panel">
      <InspectorSection title={`Variables (${state.length})`}>
        {state.length === 0 && (
          <p className="muted">
            No variables yet. Variables hold values that screens share, like a counter or a name.
          </p>
        )}
        <ul className="var-list">
          {state.map((v) => (
            <li key={v.name} className="var-row" data-testid={`var-${v.name}`}>
              <code className="var-name">{v.name}</code>
              <select
                className="pl-input"
                aria-label={`Type of ${v.name}`}
                value={v.type}
                onChange={(e) =>
                  run({ type: "updateVariable", name: v.name, varType: e.target.value as VarType })
                }
              >
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <InitialEditor
                key={`${v.name}:${v.type}:${String(v.initial)}`}
                name={v.name}
                type={v.type}
                initial={v.initial}
              />
              <button
                type="button"
                className="pl-btn pl-icon-btn"
                aria-label={`Delete ${v.name}`}
                title="Delete variable"
                onClick={() => run({ type: "removeVariable", name: v.name })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </InspectorSection>
      <InspectorSection title="Add variable">
        <form
          className="var-add"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className="pl-input"
            aria-label="Variable name"
            aria-invalid={problem ? true : undefined}
            aria-describedby="var-problem"
            placeholder="name, count, isOn…"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select
            className="pl-input"
            aria-label="Variable type"
            value={type}
            onChange={(e) => setType(e.target.value as VarType)}
          >
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <Button type="submit" variant="primary" disabled={!name || problem !== null}>
            Add
          </Button>
        </form>
        <p id="var-problem" className="var-problem" role="status">
          {problem}
        </p>
      </InspectorSection>
      <InspectorSection title="Using variables">
        <p className="muted">
          Start any text with <code>=</code> to bind it, for example{" "}
          {/* biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax shown to the user */}
          <code>{"=`Hi ${$state.name}`"}</code>. Buttons can set a variable with a{" "}
          <em>Set variable</em> action, for example <code>$state.count + 1</code>.
        </p>
      </InspectorSection>
    </div>
  );
}
