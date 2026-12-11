import { getSpec } from "@pocketloom/component-specs";
import type { NodeType, PpmNode, Project } from "@pocketloom/ppm";
import { findNode } from "@pocketloom/ppm-commands";

export type Drag = { kind: "new"; type: NodeType } | { kind: "move"; id: string };
/** `index` is the position among the target's children once a moved node has been removed from it. */
export interface DropTarget {
  parentId: string;
  index: number;
}
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}
export type RectOf = (nodeId: string) => Rect | null;
export interface Point {
  x: number;
  y: number;
}

const subtreeHas = (root: PpmNode, id: string): boolean =>
  root.id === id || root.children.some((c) => subtreeHas(c, id));

const mid = (r: Rect, axis: "x" | "y") =>
  axis === "x" ? r.left + r.width / 2 : r.top + r.height / 2;
const axisOf = (n: PpmNode): "x" | "y" => (n.type === "Row" ? "x" : "y");

/**
 * Where would a drag land if released over `hoveredId` at `point`?
 * Containers receive the node as a child (at the slot nearest the pointer along their main axis);
 * leaves place it before/after themselves in their parent. Returns null when the drop is not allowed.
 */
export function computeDrop(
  doc: Project,
  drag: Drag,
  hoveredId: string,
  point: Point,
  rectOf: RectOf,
): DropTarget | null {
  const hovered = findNode(doc, hoveredId);
  if (!hovered) return null;
  const dragId = drag.kind === "move" ? drag.id : null;
  if (dragId) {
    const dragged = findNode(doc, dragId);
    if (!dragged?.parent) return null; // unknown node or a screen root
    if (subtreeHas(dragged.node, hoveredId)) return null; // onto itself or its own descendant
  }
  const others = (n: PpmNode) => n.children.filter((c) => c.id !== dragId);

  if (getSpec(hovered.node.type).container) {
    const kids = others(hovered.node);
    if (hovered.node.type === "Box") return { parentId: hovered.node.id, index: kids.length };
    const axis = axisOf(hovered.node);
    let index = 0;
    for (const k of kids) {
      const r = rectOf(k.id);
      if (r && mid(r, axis) < (axis === "x" ? point.x : point.y)) index++;
    }
    return { parentId: hovered.node.id, index };
  }

  const parent = hovered.parent;
  if (!parent) return null;
  const siblings = others(parent);
  const at = siblings.findIndex((c) => c.id === hoveredId);
  const r = rectOf(hoveredId);
  const axis = axisOf(parent);
  const after = r ? (axis === "x" ? point.x : point.y) > mid(r, axis) : true;
  return { parentId: parent.id, index: at + (after ? 1 : 0) };
}

/** Default landing spot for keyboard "add": inside a selected container, after a selected leaf, else the screen root. */
export function defaultTarget(
  doc: Project,
  selectedId: string | null,
  screenId: string,
): DropTarget | null {
  const sel = selectedId ? findNode(doc, selectedId) : null;
  if (sel) {
    if (getSpec(sel.node.type).container)
      return { parentId: sel.node.id, index: sel.node.children.length };
    if (sel.parent) return { parentId: sel.parent.id, index: sel.index + 1 };
  }
  const screen = doc.screens.find((s) => s.id === screenId) ?? doc.screens[0];
  return screen ? { parentId: screen.root.id, index: screen.root.children.length } : null;
}

export function collectNames(doc: Project): Set<string> {
  const names = new Set<string>();
  const walk = (n: PpmNode) => {
    names.add(n.name);
    for (const c of n.children) walk(c);
  };
  for (const s of doc.screens) walk(s.root);
  return names;
}
