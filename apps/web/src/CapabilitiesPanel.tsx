import { CAPABILITIES, type CapabilityInfo, type PpmNode } from "@pocketloom/ppm";
import { findNode } from "@pocketloom/ppm-commands";
import { useEffect, useState } from "react";
import { useEditor } from "./store";

const walk = (n: PpmNode, f: (n: PpmNode) => void) => {
  f(n);
  for (const c of n.children) walk(c, f);
};

function Reason({ id, value, required }: { id: string; value: string; required: boolean }) {
  const run = useEditor((s) => s.run);
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () =>
    draft.trim() !== value &&
    run({ type: "setCapabilityReason", capability: id as CapabilityInfo["id"], reason: draft });
  return (
    <div className="field">
      <label>
        Why does the app need it?
        <textarea
          className="pl-input"
          rows={2}
          value={draft}
          aria-invalid={required && !draft.trim()}
          placeholder="Shown to the user in the permission prompt"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      </label>
      {required && !draft.trim() && (
        <span role="alert" className="field-error">
          A reason is required: both stores reject apps that ask without one.
        </span>
      )}
    </div>
  );
}

/** Capability wizard: 1 turn it on, 2 say why, 3 choose when to ask. Shows what each platform will get. */
export function CapabilitiesPanel() {
  const doc = useEditor((s) => s.doc);
  const run = useEditor((s) => s.run);
  const selectedId = useEditor((s) => s.selectedId);
  const selected = selectedId ? findNode(doc, selectedId)?.node : undefined;
  const asks = (id: string) => {
    const out: { screen: string; node: PpmNode; event: string }[] = [];
    for (const s of doc.screens)
      walk(s.root, (n) => {
        for (const [event, acts] of Object.entries(n.events))
          if (acts.some((a) => a.type === "requestPermission" && a.capability === id))
            out.push({ screen: s.name, node: n, event });
      });
    return out;
  };
  return (
    <div className="flow-panel" data-testid="capabilities-panel">
      <p className="muted">
        Turn a capability on, explain why, then pick the moment to ask. Asking at the point of use
        gets more "Allow" taps than asking at launch.
      </p>
      {CAPABILITIES.map((info) => {
        const cap = doc.capabilities.find((c) => c.id === info.id);
        const enabled = cap?.enabled === true;
        const where = asks(info.id);
        return (
          <section key={info.id} className="cap-card" data-testid={`cap-${info.id}`}>
            <label className="check">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) =>
                  run({ type: "toggleCapability", capability: info.id, enabled: e.target.checked })
                }
              />
              <strong>{info.label}</strong>
            </label>
            <p className="muted">{info.hint}</p>
            {enabled && (
              <>
                {(info.reasonRequired || cap?.reason) && (
                  <Reason id={info.id} value={cap?.reason ?? ""} required={info.reasonRequired} />
                )}
                <div className="cap-ask">
                  {info.askable ? (
                    where.length ? (
                      <ul className="flow-list" aria-label={`${info.label} is asked by`}>
                        {where.map((w) => (
                          <li key={`${w.node.id}:${w.event}`} className="muted">
                            {w.screen} › {w.node.name}.{w.event}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">Nothing asks for it yet.</p>
                    )
                  ) : (
                    <p className="muted">Asked by the code that uses it, at the moment of use.</p>
                  )}
                  {info.askable && (
                    <button
                      type="button"
                      className="pl-btn"
                      disabled={!selected}
                      title={selected ? undefined : "Select a component on the canvas first"}
                      onClick={() => {
                        if (!selected) return;
                        const have = selected.events.onClick ?? [];
                        if (
                          have.some(
                            (a) => a.type === "requestPermission" && a.capability === info.id,
                          )
                        )
                          return;
                        run({
                          type: "setEventActions",
                          nodeId: selected.id,
                          event: "onClick",
                          actions: [...have, { type: "requestPermission", capability: info.id }],
                        });
                      }}
                    >
                      {selected
                        ? `Ask when ${selected.name} is tapped`
                        : "Select a component to ask from"}
                    </button>
                  )}
                </div>
                <details>
                  <summary>What each platform gets</summary>
                  <ul className="flow-list">
                    <li className="muted">
                      Android: {info.android.length ? info.android.join(", ") : "no manifest entry"}
                    </li>
                    <li className="muted">
                      iOS: {info.iosKey ?? "no Info.plist key"}
                      {info.id === "push" || info.id === "notifications"
                        ? " · remote-notification background mode"
                        : ""}
                    </li>
                  </ul>
                </details>
                {cap?.reason && info.askable && (
                  <div className="cap-prompt" role="note" data-testid={`prompt-${info.id}`}>
                    <strong>
                      Allow “{doc.name}” to use {info.label.toLowerCase()}?
                    </strong>
                    <span>{cap.reason}</span>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
