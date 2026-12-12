import { createNode } from "@pocketloom/component-specs";
import { routeParams } from "@pocketloom/expression";
import { DEFAULT_LINK_HOST, linkFor, newId, type Project, suggestScheme } from "@pocketloom/ppm";
import { type Command, CommandError } from "@pocketloom/ppm-commands";
import { Button, InspectorSection } from "@pocketloom/ui";
import { useEffect, useState } from "react";
import { useEditor } from "./store";

type Tab = Project["navigation"]["tabs"][number];

/** A text field that commits on blur or Enter and shows the command's error instead of throwing. */
function CommitField({
  label,
  value,
  onCommit,
  mono,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => string | null;
  mono?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(value);
    setError(null);
  }, [value]);
  const commit = () => {
    if (draft === value) return;
    const e = onCommit(draft);
    setError(e);
    if (e) setDraft(value);
  };
  return (
    <div className="field">
      <label>
        {label}
        <input
          className="pl-input"
          style={mono ? { fontFamily: "var(--font-mono)" } : undefined}
          value={draft}
          aria-invalid={error !== null}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
      </label>
      {error && (
        <span role="alert" className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "screen";

/** Screens, navigation type, tabs and routes. Everything goes through commands, so it is all undoable. */
export function FlowPanel() {
  const doc = useEditor((s) => s.doc);
  const run = useEditor((s) => s.run);
  const selectedId = useEditor((s) => s.flowScreenId ?? s.doc.navigation.startScreen);
  const select = useEditor((s) => s.selectFlowScreen);
  const screen = doc.screens.find((s) => s.id === selectedId) ?? doc.screens[0];
  const nav = doc.navigation;
  const [error, setError] = useState<string | null>(null);

  /** Runs a command; a rejected one becomes a message rather than a crash. Returns the message or null. */
  const tryRun = (cmd: Command): string | null => {
    try {
      run(cmd);
      setError(null);
      return null;
    } catch (e) {
      const m = e instanceof CommandError ? e.message : "That change is not allowed.";
      setError(m);
      return m;
    }
  };

  const addScreen = () => {
    const names = new Set(doc.screens.map((s) => s.name));
    const routes = new Set(doc.screens.map((s) => s.route));
    let n = doc.screens.length + 1;
    while (names.has(`Screen ${n}`) || routes.has(`/screen-${n}`)) n++;
    const id = newId("scr");
    const root = createNode("Column", new Set());
    if (
      tryRun({
        type: "addScreen",
        screen: { id, name: `Screen ${n}`, route: `/screen-${n}`, root },
      }) === null
    )
      select(id);
  };

  if (!screen) return null;
  const params = routeParams(screen.route);
  const redirectChoices = doc.screens.filter(
    (s) => s.id !== screen.id && s.presentation !== "modal",
  );
  const firstFlag = doc.state.find((v) => v.type === "boolean")?.name;
  const tabIndex = nav.tabs.findIndex((t) => t.screenId === screen.id);
  const tab: Tab | undefined = nav.tabs[tabIndex];
  const setTab = (patch: Partial<Tab>) =>
    tryRun({
      type: "setTabs",
      tabs: nav.tabs.map((t) => (t.screenId === screen.id ? { ...t, ...patch } : t)),
    });
  const move = (from: number, to: number) => {
    const tabs = [...nav.tabs];
    const [t] = tabs.splice(from, 1);
    if (t) tabs.splice(to, 0, t);
    tryRun({ type: "setTabs", tabs });
  };

  return (
    <div className="flow-panel" data-testid="flow-panel">
      <InspectorSection title="Navigation">
        <fieldset className="seg" aria-label="Navigation type">
          {(["stack", "tabs", "drawer"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className="pl-btn"
              aria-pressed={nav.type === t}
              onClick={() => tryRun({ type: "setNavigationType", navType: t })}
            >
              {t === "stack" ? "Stack" : t === "tabs" ? "Tabs" : "Drawer"}
            </button>
          ))}
        </fieldset>
        <p className="muted">
          {nav.type === "tabs"
            ? "A bottom bar switches between the tab screens; other screens open on top of it."
            : nav.type === "drawer"
              ? "A side menu switches between its screens; other screens open on top of it."
              : "Screens open on top of each other; Back returns."}
        </p>
      </InspectorSection>

      <InspectorSection title="Screens">
        <ul className="flow-list">
          {doc.screens.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="flow-list-item"
                aria-pressed={s.id === screen.id}
                onClick={() => select(s.id)}
              >
                {s.name}
              </button>
            </li>
          ))}
        </ul>
        <Button onClick={addScreen}>Add screen</Button>
      </InspectorSection>

      <InspectorSection title={`Screen: ${screen.name}`}>
        <CommitField
          key={`${screen.id}:Name`}
          label="Name"
          value={screen.name}
          onCommit={(name) => tryRun({ type: "updateScreen", screenId: screen.id, name })}
        />
        <CommitField
          key={`${screen.id}:Route`}
          label="Route"
          value={screen.route}
          mono
          onCommit={(route) => tryRun({ type: "updateScreen", screenId: screen.id, route })}
        />
        <p className="muted">
          {params.length
            ? `Parameters: ${params.map((p) => `$route.${p}`).join(", ")}. Pass them from a Navigate action.`
            : `Add a parameter like /${slug(screen.name)}/:id to pass data in.`}
        </p>
        <fieldset className="seg" aria-label="Presentation">
          {(["push", "modal"] as const).map((m) => (
            <button
              key={m}
              type="button"
              className="pl-btn"
              aria-pressed={(screen.presentation ?? "push") === m}
              onClick={() => tryRun({ type: "updateScreen", screenId: screen.id, presentation: m })}
            >
              {m === "push" ? "Full screen" : "Modal sheet"}
            </button>
          ))}
        </fieldset>
        <div className="row-actions">
          <Button
            disabled={nav.startScreen === screen.id}
            onClick={() => tryRun({ type: "setStartScreen", screenId: screen.id })}
          >
            {nav.startScreen === screen.id ? "Start screen" : "Set as start"}
          </Button>
          <Button
            disabled={doc.screens.length === 1}
            onClick={() => tryRun({ type: "removeScreen", screenId: screen.id })}
          >
            Delete screen
          </Button>
        </div>
      </InspectorSection>

      <InspectorSection title="Guard">
        <label className="check">
          <input
            type="checkbox"
            checked={screen.guard !== undefined}
            disabled={!screen.guard && redirectChoices.length === 0}
            onChange={(e) =>
              tryRun({
                type: "setGuard",
                screenId: screen.id,
                guard: e.target.checked
                  ? {
                      when: firstFlag ? `$state.${firstFlag}` : "true",
                      redirectTo: redirectChoices[0]?.id ?? "",
                    }
                  : null,
              })
            }
          />
          Require a condition to open this screen
        </label>
        {!screen.guard && redirectChoices.length === 0 && (
          <p className="muted">A guard needs another screen to send people to.</p>
        )}
        {screen.guard ? (
          <div className="guard-row">
            <CommitField
              key={`${screen.id}:Guard`}
              label="Condition"
              value={screen.guard.when}
              mono
              onCommit={(when) =>
                tryRun({
                  type: "setGuard",
                  screenId: screen.id,
                  guard: { ...screen.guard!, when },
                })
              }
            />
            <label className="field">
              Otherwise go to
              <select
                className="pl-input"
                value={screen.guard.redirectTo}
                onChange={(e) =>
                  tryRun({
                    type: "setGuard",
                    screenId: screen.id,
                    guard: { ...screen.guard!, redirectTo: e.target.value },
                  })
                }
              >
                {redirectChoices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <p className="muted">
            Send people to another screen unless a condition holds, for example{" "}
            <code>$state.signedIn</code>. It is checked when they arrive.
          </p>
        )}
      </InspectorSection>

      <InspectorSection title="Deep links">
        <label className="check">
          <input
            type="checkbox"
            checked={nav.links !== undefined}
            onChange={(e) =>
              tryRun({
                type: "setLinks",
                links: e.target.checked
                  ? { scheme: suggestScheme(doc.name), hosts: [DEFAULT_LINK_HOST] }
                  : null,
              })
            }
          />
          Open the app from links
        </label>
        {nav.links ? (
          <>
            <CommitField
              key={`links:scheme:${nav.links.scheme}`}
              label="Link scheme"
              value={nav.links.scheme}
              mono
              onCommit={(scheme) => tryRun({ type: "setLinks", links: { ...nav.links!, scheme } })}
            />
            <CommitField
              key={`links:hosts:${nav.links.hosts.join(",")}`}
              label="Link hosts (comma separated, empty for any)"
              value={nav.links.hosts.join(", ")}
              mono
              onCommit={(v) =>
                tryRun({
                  type: "setLinks",
                  links: {
                    ...nav.links!,
                    hosts: v
                      .split(",")
                      .map((h) => h.trim())
                      .filter(Boolean),
                  },
                })
              }
            />
            <ul className="link-list" data-testid="link-list">
              {doc.screens.map((s) => {
                const url = linkFor(doc, s) ?? "";
                return (
                  <li key={s.id}>
                    <span>{s.name}</span>
                    <code>{url}</code>
                    <Button
                      aria-label={`Copy link to ${s.name}`}
                      onClick={() => void navigator.clipboard?.writeText(url)}
                    >
                      Copy
                    </Button>
                  </li>
                );
              })}
            </ul>
            <p className="muted">
              Replace <code>:id</code> with a value. Guards still apply: a link to a guarded screen
              lands on its redirect.
            </p>
          </>
        ) : (
          <p className="muted">
            Let a link such as <code>myapp://open/workout/3</code> open a screen in the generated
            app.
          </p>
        )}
      </InspectorSection>

      <InspectorSection title={nav.type === "drawer" ? "Side menu" : "Tab bar"}>
        <label className="check">
          <input
            type="checkbox"
            checked={tab !== undefined}
            onChange={(e) =>
              tryRun({
                type: "setTabs",
                tabs: e.target.checked
                  ? [...nav.tabs, { screenId: screen.id, label: screen.name, icon: "home" }]
                  : nav.tabs.filter((t) => t.screenId !== screen.id),
              })
            }
          />
          {nav.type === "drawer" ? "Show this screen in the menu" : "Show this screen as a tab"}
        </label>
        {tab && (
          <>
            <CommitField
              key={`${screen.id}:tab-label`}
              label="Tab label"
              value={tab.label ?? ""}
              onCommit={(label) => setTab({ label })}
            />
            <CommitField
              key={`${screen.id}:tab-icon`}
              label="Tab icon"
              value={tab.icon ?? ""}
              onCommit={(icon) => setTab({ icon })}
            />
          </>
        )}
        {nav.tabs.length > 0 && (
          <ol className="flow-list" aria-label="Tab order">
            {nav.tabs.map((t, i) => (
              <li key={t.screenId} className="flow-tab">
                <span>{t.label || doc.screens.find((s) => s.id === t.screenId)?.name}</span>
                <span>
                  <button
                    type="button"
                    className="pl-btn pl-icon-btn"
                    aria-label={`Move ${t.label ?? "tab"} up`}
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="pl-btn pl-icon-btn"
                    aria-label={`Move ${t.label ?? "tab"} down`}
                    disabled={i === nav.tabs.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </InspectorSection>
      {error && (
        <p role="alert" className="field-error" data-testid="flow-error">
          {error}
        </p>
      )}
    </div>
  );
}
