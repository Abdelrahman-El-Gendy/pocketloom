import {
  type DataSource,
  dataSourceProblem,
  identProblem,
  inferFields,
  itemsAt,
  newId,
  rowsFromJson,
} from "@pocketloom/ppm";
import { Button, InspectorSection } from "@pocketloom/ui";
import { useEffect, useState } from "react";
import { useEditor } from "./store";

/** Text field that commits on blur or Enter; a rejected value reverts and says why. */
function Field({
  label,
  value,
  placeholder,
  onCommit,
  problem,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onCommit: (v: string) => void;
  /** Why `draft` cannot be committed, or null. */
  problem: (draft: string) => string | null;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const bad = draft === value ? null : problem(draft);
  const commit = () => (draft === value ? undefined : bad ? setDraft(value) : onCommit(draft));
  return (
    <label className="field">
      {label}
      <input
        className="pl-input"
        aria-invalid={bad ? true : undefined}
        placeholder={placeholder}
        spellCheck={false}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      {bad && (
        <span className="var-problem" role="status">
          {bad}
        </span>
      )}
    </label>
  );
}

function SourceEditor({ d }: { d: DataSource }) {
  const run = useEditor((s) => s.run);
  const doc = useEditor((s) => s.doc);
  const [pasted, setPasted] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [header, setHeader] = useState({ k: "", v: "" });
  const check = (patch: Partial<DataSource>) => dataSourceProblem({ ...d, ...patch }, doc);
  const update = (patch: Partial<Omit<DataSource, "id">>) =>
    run({ type: "updateDataSource", dataSourceId: d.id, patch });
  const headerProblem = header.k
    ? check({ headers: { ...d.headers, [header.k]: header.v } })
    : null;

  const readPasted = () => {
    let json: unknown;
    try {
      json = JSON.parse(pasted);
    } catch {
      setPasteError("That is not valid JSON.");
      return;
    }
    if (!itemsAt(json, d.itemsPath)) {
      setPasteError(
        d.itemsPath
          ? `No array at "${d.itemsPath}" in that response. Check Items path.`
          : "The response is not an array. If the rows sit under a key, set Items path (for example data.items).",
      );
      return;
    }
    const fields = inferFields(json, d.itemsPath);
    if (fields.length === 0) {
      setPasteError("The first item has no text, number or true/false values to read.");
      return;
    }
    setPasteError(null);
    // Keep the first rows only: the sample is for the editor, not a copy of the API.
    update({ fields, sample: rowsFromJson(json, d.itemsPath, fields).slice(0, 20) });
    setPasted("");
  };

  return (
    <section data-testid={`rest-${d.name}`} className="coll">
      <InspectorSection title={`${d.name} · ${d.method} (${d.sample.length} sample rows)`}>
        <div className="var-row">
          <Field
            label={`Name of ${d.name}`}
            value={d.name}
            problem={(v) => check({ name: v })}
            onCommit={(name) => update({ name })}
          />
          <button
            type="button"
            className="pl-btn pl-icon-btn"
            aria-label={`Delete ${d.name}`}
            title="Delete data source"
            onClick={() => run({ type: "removeDataSource", dataSourceId: d.id })}
          >
            ✕
          </button>
        </div>
        <Field
          label={`Base URL of ${d.name}`}
          value={d.baseUrl}
          placeholder="https://jsonplaceholder.typicode.com"
          problem={(v) => check({ baseUrl: v })}
          onCommit={(baseUrl) => update({ baseUrl })}
        />
        <Field
          label={`Path of ${d.name}`}
          value={d.path}
          placeholder="/users"
          problem={(v) => check({ path: v })}
          onCommit={(path) => update({ path })}
        />
        <label className="field">
          Method
          <select
            className="pl-input"
            aria-label={`Method of ${d.name}`}
            value={d.method}
            onChange={(e) => update({ method: e.target.value as DataSource["method"] })}
          >
            <option>GET</option>
            <option>POST</option>
          </select>
        </label>
        <Field
          label={`Items path of ${d.name}`}
          value={d.itemsPath}
          placeholder="empty when the response is the array"
          problem={(v) => check({ itemsPath: v })}
          onCommit={(itemsPath) => update({ itemsPath })}
        />
        <div>
          <strong>Headers</strong>
          <p className="muted">
            Never put a key here. For one, name the header and write a placeholder such as{" "}
            <code>{"{{API_KEY}}"}</code>; fill it in <code>BuildSecrets.kt</code> of the generated
            app.
          </p>
          <ul className="action-list">
            {Object.entries(d.headers).map(([k, v]) => (
              <li key={k} className="var-row">
                <code>
                  {k}: {v}
                </code>
                <button
                  type="button"
                  className="pl-btn pl-icon-btn"
                  aria-label={`Remove header ${k} of ${d.name}`}
                  onClick={() => {
                    const { [k]: _gone, ...rest } = d.headers;
                    update({ headers: rest });
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <form
            className="var-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!header.k || headerProblem) return;
              update({ headers: { ...d.headers, [header.k]: header.v } });
              setHeader({ k: "", v: "" });
            }}
          >
            <input
              className="pl-input"
              aria-label={`Header name for ${d.name}`}
              placeholder="Accept"
              value={header.k}
              onChange={(e) => setHeader({ ...header, k: e.target.value })}
            />
            <input
              className="pl-input"
              aria-label={`Header value for ${d.name}`}
              placeholder="application/json"
              value={header.v}
              onChange={(e) => setHeader({ ...header, v: e.target.value })}
            />
            <Button type="submit" disabled={!header.k || headerProblem !== null}>
              Add
            </Button>
          </form>
          {headerProblem && (
            <p className="var-problem" role="status">
              {headerProblem}
            </p>
          )}
        </div>
        <div>
          <strong>Response</strong>
          <p className="muted">
            Fields:{" "}
            {d.fields.length ? d.fields.map((f) => `${f.name} (${f.type})`).join(", ") : "none yet"}
          </p>
          <textarea
            className="pl-input"
            aria-label={`Sample response of ${d.name}`}
            rows={4}
            spellCheck={false}
            placeholder='Paste a JSON response, e.g. [{"id": 1, "name": "Ada"}]'
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <Button type="button" disabled={!pasted.trim()} onClick={readPasted}>
            Read fields from response
          </Button>
          {pasteError && (
            <p className="var-problem" role="alert">
              {pasteError}
            </p>
          )}
        </div>
      </InspectorSection>
    </section>
  );
}

/** REST data sources on the Data tab. The editor never calls the network: a pasted response stands in. */
export function RestSources() {
  const run = useEditor((s) => s.run);
  const doc = useEditor((s) => s.doc);
  const [name, setName] = useState("");
  const problem = name
    ? identProblem(name, [
        ...doc.dataSources.map((d) => d.name),
        ...doc.collections.map((c) => c.name),
      ])
    : null;
  const add = () => {
    if (!name || problem) return;
    run({
      type: "addDataSource",
      dataSource: {
        id: newId("ds"),
        name,
        baseUrl: "",
        path: "",
        method: "GET",
        headers: {},
        itemsPath: "",
        fields: [],
        sample: [],
      },
    });
    setName("");
  };
  return (
    <div data-testid="rest-sources">
      {doc.dataSources.map((d) => (
        <SourceEditor key={d.id} d={d} />
      ))}
      <InspectorSection title="Add REST data source">
        <form
          className="var-add"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className="pl-input"
            aria-label="Data source name"
            aria-invalid={problem ? true : undefined}
            placeholder="users, posts…"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            type="submit"
            variant="primary"
            aria-label="Add data source"
            disabled={!name || problem !== null}
          >
            Add
          </Button>
        </form>
        {problem && (
          <p className="var-problem" role="status">
            {problem}
          </p>
        )}
        <p className="muted">
          A List can read a data source like a collection. The generated app fetches it over HTTP
          and shows loading, error and empty states. Read <code>$data.name.loading</code>,{" "}
          <code>.error</code> or <code>.count</code> in expressions.
        </p>
      </InspectorSection>
    </div>
  );
}
