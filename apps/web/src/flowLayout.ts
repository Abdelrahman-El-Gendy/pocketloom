import type { PpmNode, Project } from "@pocketloom/ppm";

export const CARD_W = 200;
export const CARD_H = 92;
const COL_GAP = 90;
const ROW_GAP = 40;

export interface FlowEdge {
  /** from|to, one arrow per pair; `labels` lists every trigger that goes this way. */
  id: string;
  from: string;
  to: string;
  labels: string[];
  /** Only a guard sends people along this arrow (drawn dashed). */
  guard?: boolean;
}

const walk = (n: PpmNode, f: (n: PpmNode) => void) => {
  f(n);
  for (const c of n.children) walk(c, f);
};

/** Arrows between screens: every navigate action plus the document's explicit edges, merged per pair. Self-links are dropped. */
export function flowEdges(doc: Project): FlowEdge[] {
  const ids = new Set(doc.screens.map((s) => s.id));
  const map = new Map<string, FlowEdge>();
  const add = (from: string, to: string, label: string) => {
    if (from === to || !ids.has(from) || !ids.has(to)) return;
    const id = `${from}|${to}`;
    const e = map.get(id) ?? { id, from, to, labels: [] };
    if (label && !e.labels.includes(label)) e.labels.push(label);
    map.set(id, e);
  };
  for (const s of doc.screens)
    walk(s.root, (n) => {
      for (const [ev, acts] of Object.entries(n.events))
        for (const a of acts) if (a.type === "navigate") add(s.id, a.to, `${n.name}.${ev}`);
    });
  for (const e of doc.navigation.edges) add(e.from, e.to, e.trigger ?? "");
  // A guard sends people from the guarded screen to its redirect. A real link between the pair wins.
  for (const s of doc.screens) {
    if (!s.guard) continue;
    const before = map.has(`${s.id}|${s.guard.redirectTo}`);
    add(s.id, s.guard.redirectTo, `guard: ${s.guard.when}`);
    const e = map.get(`${s.id}|${s.guard.redirectTo}`);
    if (e && !before) e.guard = true;
  }
  return [...map.values()];
}

export interface Placed {
  x: number;
  y: number;
}

/** Columns by distance from the entry points (start screen and tabs); unreachable screens form the last column. */
export function flowLayout(doc: Project): Map<string, Placed> {
  const edges = flowEdges(doc);
  const out = new Map<string, string[]>();
  for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const depth = new Map<string, number>();
  const roots = [doc.navigation.startScreen, ...doc.navigation.tabs.map((t) => t.screenId)];
  let frontier = roots.filter((r) => doc.screens.some((s) => s.id === r));
  for (const r of frontier) depth.set(r, 0);
  for (let d = 1; frontier.length; d++) {
    const next: string[] = [];
    for (const f of frontier)
      for (const t of out.get(f) ?? [])
        if (!depth.has(t)) {
          depth.set(t, d);
          next.push(t);
        }
    frontier = next;
  }
  const maxDepth = Math.max(0, ...depth.values());
  const columns = new Map<number, string[]>();
  for (const s of doc.screens) {
    const col = depth.get(s.id) ?? (depth.size === doc.screens.length ? 0 : maxDepth + 1);
    columns.set(col, [...(columns.get(col) ?? []), s.id]);
  }
  const placed = new Map<string, Placed>();
  for (const [col, ids] of columns)
    ids.forEach((id, row) => {
      placed.set(id, { x: col * (CARD_W + COL_GAP), y: row * (CARD_H + ROW_GAP) });
    });
  return placed;
}

/** SVG path between two cards: right edge to left edge, or a U-curve underneath for links that go back. */
export function edgePath(a: Placed, b: Placed): string {
  if (b.x > a.x) {
    const x1 = a.x + CARD_W,
      y1 = a.y + CARD_H / 2,
      x2 = b.x,
      y2 = b.y + CARD_H / 2,
      dx = Math.max(40, (x2 - x1) / 2);
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  }
  const x1 = a.x + CARD_W / 2,
    y1 = a.y + CARD_H,
    x2 = b.x + CARD_W / 2,
    y2 = b.y + CARD_H,
    low = Math.max(y1, y2) + 48;
  return `M${x1},${y1} C${x1},${low} ${x2},${low} ${x2},${y2}`;
}
