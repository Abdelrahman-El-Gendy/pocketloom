import { DEFAULT_LINK_HOST, formsOf, matchLink } from "@pocketloom/ppm";
import { ScreenBody, ScreenView, themeVars } from "@pocketloom/renderer-web";
import {
  answerPrompt,
  back,
  canGoBack,
  createSim,
  currentFrame,
  type DataForce,
  dataState,
  dispatch,
  drawerMenu,
  formStatus,
  layers,
  liveVars,
  openLink,
  type Sim,
  selectTab,
  setDataForce,
  setDrawer,
  setField,
  tabBar,
} from "@pocketloom/simulator";
import { useEffect, useMemo, useState } from "react";
import { DevicePanel } from "./DevicePanel";
import { useEditor } from "./store";

/** Runs the design: tap buttons, change state, navigate, answer permission prompts. Nothing is saved. */
export function Simulator() {
  const doc = useEditor((s) => s.doc);
  const mode = useEditor((s) => s.previewMode);
  const [sim, setSim] = useState<Sim>(() => createSim(doc));
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  // Editing (or undoing) while the simulator is open starts the app over on the new design.
  useEffect(() => setSim((s) => createSim(doc, s.device)), [doc]);

  const frame = currentFrame(sim);
  const lay = layers(doc, sim);
  // With a modal open the screen beneath it stays on the phone and the modal is a sheet over it.
  const screen = doc.screens.find((s) => s.id === lay.base?.screenId);
  const sheet = lay.modal ? doc.screens.find((s) => s.id === lay.modal?.screenId) : undefined;
  const vars = useMemo(() => liveVars(doc, sim, lay.base), [doc, sim, lay.base]);
  const sheetVars = useMemo(
    () => (lay.modal ? liveVars(doc, sim, lay.modal) : []),
    [doc, sim, lay.modal],
  );
  const dataStatus = useMemo(
    () =>
      Object.fromEntries(doc.dataSources.map((d) => [d.name, dataState(doc, sim, d.name).status])),
    [doc, sim],
  );
  const onEvent = (id: string, event: string, item?: Parameters<typeof dispatch>[4]) =>
    setSim((s) => dispatch(doc, s, id, event, item));
  // What every form field shows right now, and whether each form may be submitted.
  const forms = useMemo(() => {
    const fields: Record<string, { value: string; error: string; shown: boolean }> = {};
    const valid: Record<string, boolean> = {};
    for (const f of formsOf(doc)) {
      const st = formStatus(doc, sim, f.key);
      valid[f.key] = st.valid;
      for (const x of st.fields)
        fields[`${f.key}.${x.name}`] = { value: x.value, error: x.error, shown: x.shown };
    }
    return {
      fields,
      valid,
      onField: (form: string, field: string, value: string) =>
        setSim((s) => setField(doc, s, form, field, value)),
    };
  }, [doc, sim]);
  const tabs = tabBar(doc, sim);
  const menu = drawerMenu(doc, sim);
  if (!screen) return <p className="muted">This project has no screens.</p>;

  const footer = tabs && (
    <nav className="sim-tabs" style={themeVars(doc, mode)} aria-label="Tab bar">
      {tabs.map((t) => (
        <button
          key={t.screenId}
          type="button"
          aria-current={t.active ? "page" : undefined}
          data-testid={`sim-tab-${t.screenId}`}
          onClick={() => setSim((s) => selectTab(doc, s, t.screenId))}
        >
          <span aria-hidden="true">•</span>
          {t.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="sim" data-testid="simulator">
      <div className="sim-stage">
        <div className="sim-bar">
          <button
            type="button"
            className="pl-btn"
            disabled={(!canGoBack(sim) && !sim.drawerOpen) || sim.prompt !== null}
            onClick={() => setSim(back)}
          >
            ← Back
          </button>
          <button
            type="button"
            className="pl-btn"
            onClick={() => setSim((s) => createSim(doc, s.device))}
          >
            Restart
          </button>
          <code className="muted" data-testid="sim-route">
            {screen.route}
            {frame && Object.keys(frame.args).length ? ` ${JSON.stringify(frame.args)}` : ""}
          </code>
          {doc.navigation.links && (
            <form
              className="sim-link"
              onSubmit={(e) => {
                e.preventDefault();
                const url = linkUrl.trim();
                if (!url) return;
                setLinkError(matchLink(doc, url) ? null : "No screen matches that link");
                setSim((s) => openLink(doc, s, url));
              }}
            >
              <input
                className="pl-input"
                aria-label="Open link"
                placeholder={`${doc.navigation.links.scheme}://${doc.navigation.links.hosts[0] ?? DEFAULT_LINK_HOST}/…`}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
              <button type="submit" className="pl-btn">
                Open link
              </button>
              {linkError && (
                <span className="field-error" role="alert">
                  {linkError}
                </span>
              )}
            </form>
          )}
        </div>
        {!sim.device.online && (
          <p className="sim-offline" role="status" data-testid="sim-offline">
            Offline: the phone has no connection
          </p>
        )}
        <div className="sim-phone">
          <ScreenView
            screen={screen}
            doc={doc}
            ctx={{
              mode,
              vars,
              dataStatus,
              onEvent,
              forms,
            }}
            {...(footer ? { footer } : {})}
          />
          {sheet && (
            <div className="sim-scrim sim-sheet-scrim">
              <button
                type="button"
                className="sim-drawer-close"
                aria-label="Dismiss"
                data-testid="sim-sheet-dismiss"
                onClick={() => setSim(back)}
              />
              <section className="sim-sheet" aria-label={sheet.name} data-testid="sim-sheet">
                <ScreenBody
                  screen={sheet}
                  doc={doc}
                  ctx={{ mode, vars: sheetVars, dataStatus, onEvent, forms }}
                />
              </section>
            </div>
          )}
          {menu && !menu.open && (
            <button
              type="button"
              className="sim-menu-btn"
              aria-label="Open menu"
              data-testid="sim-menu-open"
              onClick={() => setSim((s) => setDrawer(doc, s, true))}
            >
              ☰
            </button>
          )}
          {menu?.open && (
            <div className="sim-scrim sim-drawer-scrim">
              <nav
                className="sim-drawer"
                style={themeVars(doc, mode)}
                aria-label="Side menu"
                data-testid="sim-drawer"
              >
                {menu.items.map((i) => (
                  <button
                    key={i.screenId}
                    type="button"
                    className="sim-drawer-item"
                    aria-current={i.active ? "page" : undefined}
                    data-testid={`sim-menu-${i.screenId}`}
                    onClick={() => setSim((s) => selectTab(doc, s, i.screenId))}
                  >
                    {i.label}
                  </button>
                ))}
              </nav>
              <button
                type="button"
                className="sim-drawer-close"
                aria-label="Close menu"
                onClick={() => setSim((s) => setDrawer(doc, s, false))}
              />
            </div>
          )}
          {sim.prompt && (
            <div className="sim-scrim">
              <div
                role="alertdialog"
                aria-label="Permission request"
                className="sim-dialog"
                data-testid="sim-prompt"
              >
                <strong>
                  Allow “{doc.name}” to use {sim.prompt.capability}?
                </strong>
                {sim.prompt.reason && <span>{sim.prompt.reason}</span>}
                <div className="row-actions">
                  <button
                    type="button"
                    className="pl-btn"
                    onClick={() => setSim((s) => answerPrompt(s, false))}
                  >
                    Don’t allow
                  </button>
                  <button
                    type="button"
                    className="pl-btn"
                    onClick={() => setSim((s) => answerPrompt(s, true))}
                  >
                    Allow
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <aside className="sim-side" aria-label="Simulator state">
        <h2>State</h2>
        {doc.state.length === 0 ? (
          <p className="muted">No variables.</p>
        ) : (
          <dl data-testid="sim-state">
            {doc.state.map((v) => (
              <div key={v.name}>
                <dt>{v.name}</dt>
                <dd data-testid={`sim-var-${v.name}`}>{String(sim.vars[v.name])}</dd>
              </div>
            ))}
          </dl>
        )}
        {doc.dataSources.length > 0 && (
          <section data-testid="sim-data" aria-label="Data sources">
            <h2>Data</h2>
            <p className="muted">
              The editor never calls the network: sources answer with their sample rows.
            </p>
            {doc.dataSources.map((d) => (
              <label key={d.id} className="field">
                {d.name}
                <select
                  className="pl-input"
                  aria-label={`${d.name} response`}
                  value={sim.dataForce[d.name] ?? ""}
                  onChange={(e) =>
                    setSim((s) => setDataForce(s, d.name, (e.target.value as DataForce) || null))
                  }
                >
                  <option value="">Normal ({dataState(doc, sim, d.name).status})</option>
                  <option value="loading">Still loading</option>
                  <option value="error">Fails</option>
                  <option value="empty">Returns nothing</option>
                </select>
              </label>
            ))}
          </section>
        )}
        <DevicePanel sim={sim} setSim={setSim} capabilities={doc.capabilities} />
        <h2>Permissions</h2>
        <p className="muted" data-testid="sim-permissions">
          {Object.keys(sim.permissions).length
            ? Object.entries(sim.permissions)
                .map(([k, v]) => `${k}: ${v}`)
                .join(" · ")
            : "None asked yet."}
        </p>
        <h2>Log</h2>
        <ol className="sim-log" data-testid="sim-log">
          {sim.log.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: an append-only log has no stable id
            <li key={i}>{l}</li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
