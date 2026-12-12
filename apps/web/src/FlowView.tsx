import { lint } from "@pocketloom/flow-lint";
import { useMemo } from "react";
import { CARD_H, CARD_W, edgePath, flowEdges, flowLayout } from "./flowLayout";
import { useEditor } from "./store";

const PAD = 48;

/** The screens as cards and the navigation between them as arrows. Select a card to edit it in the Flow tab. */
export function FlowView() {
  const doc = useEditor((s) => s.doc);
  const selected = useEditor((s) => s.flowScreenId ?? s.doc.navigation.startScreen);
  const select = useEditor((s) => s.selectFlowScreen);
  const placed = useMemo(() => flowLayout(doc), [doc]);
  const edges = useMemo(() => flowEdges(doc), [doc]);
  const issues = useMemo(() => lint(doc), [doc]);
  const tabIds = new Set(doc.navigation.tabs.map((t) => t.screenId));
  const width = Math.max(...[...placed.values()].map((p) => p.x + CARD_W), CARD_W) + PAD * 2;
  const height = Math.max(...[...placed.values()].map((p) => p.y + CARD_H), CARD_H) + PAD * 2 + 56;
  return (
    <div className="flow" data-testid="flow-view">
      <div className="flow-world" style={{ width, height }}>
        <svg className="flow-edges" width={width} height={height} aria-hidden="true">
          <defs>
            <marker
              id="flow-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
            </marker>
          </defs>
          <g transform={`translate(${PAD},${PAD})`}>
            {edges.map((e) => {
              const a = placed.get(e.from);
              const b = placed.get(e.to);
              if (!a || !b) return null;
              const active = e.from === selected || e.to === selected;
              return (
                <path
                  key={e.id}
                  d={edgePath(a, b)}
                  className="flow-edge"
                  data-active={active}
                  data-guard={e.guard ? "true" : undefined}
                  data-testid={`flow-edge-${e.from}-${e.to}`}
                  markerEnd="url(#flow-arrow)"
                >
                  <title>{e.labels.join(", ") || "link"}</title>
                </path>
              );
            })}
          </g>
        </svg>
        {doc.screens.map((s) => {
          const p = placed.get(s.id);
          if (!p) return null;
          const mine = issues.filter((i) => i.screenId === s.id);
          const errors = mine.filter((i) => i.severity === "error").length;
          const isStart = s.id === doc.navigation.startScreen;
          return (
            <button
              key={s.id}
              type="button"
              className="flow-card"
              data-testid={`flow-card-${s.id}`}
              aria-pressed={s.id === selected}
              style={{ left: p.x + PAD, top: p.y + PAD, width: CARD_W, height: CARD_H }}
              onClick={() => select(s.id)}
            >
              <span className="flow-card-name">{s.name}</span>
              <code className="flow-card-route">{s.route}</code>
              <span className="flow-badges">
                {isStart && <span className="flow-badge">Start</span>}
                {tabIds.has(s.id) && <span className="flow-badge">Tab</span>}
                {mine.length > 0 && (
                  <span className="flow-badge" data-severity={errors ? "error" : "warning"}>
                    {mine.length} {mine.length === 1 ? "issue" : "issues"}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
