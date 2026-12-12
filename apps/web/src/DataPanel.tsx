import { type Collection, collectionProblem, identProblem, newId, zeroFor } from "@pocketloom/ppm";
import { Button, InspectorSection } from "@pocketloom/ui";
import { useState } from "react";
import { RestSources } from "./RestSources";
import { useEditor } from "./store";

type FieldType = Collection["fields"][number]["type"];
const TYPES: FieldType[] = ["string", "number", "boolean"];

/** One cell. Text and numbers commit on blur or Enter (an invalid number reverts); a boolean is a checkbox. */
function Cell({
  label,
  type,
  value,
  onCommit,
}: {
  label: string;
  type: FieldType;
  value: unknown;
  onCommit: (v: string | number | boolean) => void;
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));
  if (type === "boolean")
    return (
      <input
        type="checkbox"
        aria-label={label}
        checked={value === true}
        onChange={(e) => onCommit(e.target.checked)}
      />
    );
  const commit = () => {
    if (type === "string") return draft === value ? undefined : onCommit(draft);
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n)) {
      if (n !== value) onCommit(n);
    } else setDraft(value == null ? "" : String(value));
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

function CollectionEditor({ c }: { c: Collection }) {
  const run = useEditor((s) => s.run);
  const collections = useEditor((s) => s.doc.collections);
  const [field, setField] = useState("");
  const [type, setType] = useState<FieldType>("string");
  const [name, setName] = useState(c.name);
  const fieldProblem = field
    ? identProblem(
        field,
        c.fields.map((f) => f.name),
      )
    : null;
  const nameProblem = name === c.name ? null : collectionProblem({ ...c, name }, collections);
  const update = (patch: {
    name?: string;
    fields?: Collection["fields"];
    rows?: Collection["rows"];
  }) => run({ type: "updateCollection", collectionId: c.id, ...patch });
  const setCell = (i: number, key: string, v: string | number | boolean) =>
    update({ rows: c.rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)) });
  return (
    <section data-testid={`collection-${c.name}`} className="coll">
      <InspectorSection title={`${c.name} (${c.rows.length} rows)`}>
        <div className="var-row">
          <input
            className="pl-input"
            aria-label={`Name of ${c.name}`}
            aria-invalid={nameProblem ? true : undefined}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => (name !== c.name && !nameProblem ? update({ name }) : setName(c.name))}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <button
            type="button"
            className="pl-btn pl-icon-btn"
            aria-label={`Delete ${c.name}`}
            title="Delete collection"
            onClick={() => run({ type: "removeCollection", collectionId: c.id })}
          >
            ✕
          </button>
        </div>
        {nameProblem && (
          <p className="var-problem" role="status">
            {nameProblem}
          </p>
        )}
        <div className="coll-scroll">
          <table className="coll-table">
            <thead>
              <tr>
                {c.fields.map((f) => (
                  <th key={f.name} scope="col">
                    <code>{f.name}</code>
                    <select
                      className="pl-input"
                      aria-label={`Type of ${c.name}.${f.name}`}
                      value={f.type}
                      onChange={(e) =>
                        update({
                          fields: c.fields.map((x) =>
                            x.name === f.name ? { ...x, type: e.target.value as FieldType } : x,
                          ),
                          // A changed type resets that column rather than keeping values of the wrong type.
                          rows: c.rows.map((r) => ({
                            ...r,
                            [f.name]: zeroFor(e.target.value as FieldType),
                          })),
                        })
                      }
                    >
                      {TYPES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="pl-btn pl-icon-btn"
                      aria-label={`Remove field ${f.name}`}
                      title="Remove field"
                      onClick={() => update({ fields: c.fields.filter((x) => x.name !== f.name) })}
                    >
                      ✕
                    </button>
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {c.rows.map((r, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
                <tr key={i} data-testid={`row-${c.name}-${i}`}>
                  {c.fields.map((f) => (
                    <td key={`${f.name}:${f.type}`}>
                      <Cell
                        label={`${c.name} row ${i + 1} ${f.name}`}
                        type={f.type}
                        value={r[f.name]}
                        onCommit={(v) => setCell(i, f.name, v)}
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="pl-btn pl-icon-btn"
                      aria-label={`Delete ${c.name} row ${i + 1}`}
                      title="Delete row"
                      onClick={() => update({ rows: c.rows.filter((_, j) => j !== i) })}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          disabled={c.fields.length === 0}
          onClick={() =>
            update({
              rows: [...c.rows, Object.fromEntries(c.fields.map((f) => [f.name, zeroFor(f.type)]))],
            })
          }
        >
          Add row
        </Button>
        <form
          className="var-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!field || fieldProblem) return;
            update({ fields: [...c.fields, { name: field, type }] });
            setField("");
          }}
        >
          <input
            className="pl-input"
            aria-label={`New field of ${c.name}`}
            aria-invalid={fieldProblem ? true : undefined}
            placeholder="field name"
            value={field}
            onChange={(e) => setField(e.target.value)}
          />
          <select
            className="pl-input"
            aria-label={`Kind of new field in ${c.name}`}
            value={type}
            onChange={(e) => setType(e.target.value as FieldType)}
          >
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <Button type="submit" disabled={!field || fieldProblem !== null}>
            Add field
          </Button>
        </form>
        {fieldProblem && (
          <p className="var-problem" role="status">
            {fieldProblem}
          </p>
        )}
      </InspectorSection>
    </section>
  );
}

/** Mock data: tables of sample rows that a List can repeat its first child over (`$item.<field>`). */
export function DataPanel() {
  const collections = useEditor((s) => s.doc.collections);
  const run = useEditor((s) => s.run);
  const [name, setName] = useState("");
  const problem = name
    ? identProblem(
        name,
        collections.map((c) => c.name),
      )
    : null;
  const add = () => {
    if (!name || problem) return;
    run({
      type: "addCollection",
      collection: {
        id: newId("col"),
        name,
        fields: [{ name: "title", type: "string" }],
        rows: [{ title: "First item" }],
      },
    });
    setName("");
  };
  return (
    <div data-testid="data-panel">
      {collections.length === 0 && (
        <InspectorSection title="Collections">
          <p className="muted">
            No collections yet. A collection is a table of sample rows. Point a List at one and its
            first child repeats once per row.
          </p>
        </InspectorSection>
      )}
      {collections.map((c) => (
        <CollectionEditor key={c.id} c={c} />
      ))}
      <InspectorSection title="Add collection">
        <form
          className="var-add"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className="pl-input"
            aria-label="Collection name"
            aria-invalid={problem ? true : undefined}
            placeholder="workouts, products…"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={!name || problem !== null}>
            Add
          </Button>
        </form>
        {problem && (
          <p className="var-problem" role="status">
            {problem}
          </p>
        )}
      </InspectorSection>
      <RestSources />
      <InspectorSection title="Using collections">
        <p className="muted">
          Select a List, choose its <em>Data source</em>, and put one component inside it. Inside,
          bind text with <code>$item.title</code>, for example{" "}
          {/* biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax shown to the user */}
          <code>{"=`${$item.title}`"}</code>.
        </p>
      </InspectorSection>
    </div>
  );
}
