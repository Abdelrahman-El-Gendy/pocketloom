import { createNode } from "@pocketloom/component-specs";
import { dataVars, formVars, itemVars, routeVars, type StateVar } from "@pocketloom/expression";
import {
  fitly,
  formsOf,
  listScope,
  migrate,
  type NodeType,
  type Project,
  type ThemeMode,
} from "@pocketloom/ppm";
import { type Command, diffPatch, findNode, History } from "@pocketloom/ppm-commands";
import { useMemo } from "react";
import { create } from "zustand";
import { collectNames, type Drag, type DropTarget } from "./dnd";

export type SaveState = "saved" | "saving" | "offline" | "error" | "unsaved";
export interface EditorState {
  doc: Project;
  selectedId: string | null;
  selectedScreenId: string;
  canUndo: boolean;
  canRedo: boolean;
  saveState: SaveState;
  version: number;
  /** Active tab of the right-hand panel. Selecting a node switches it to the inspector. */
  rightTab: string;
  /** Center area: the device canvas or the screen-flow graph. */
  view: "design" | "flow" | "run";
  setView: (v: "design" | "flow" | "run") => void;
  /** The screen selected in the flow graph (null = the start screen). */
  flowScreenId: string | null;
  selectFlowScreen: (id: string | null) => void;
  setRightTab: (t: string) => void;
  /** Which half of the user theme the canvas previews (editor-only, not saved). */
  previewMode: ThemeMode;
  setPreviewMode: (m: ThemeMode) => void;
  /** Transient drag state (not part of the document or history). */
  dragging: Drag | null;
  dropTarget: DropTarget | null;
  setDrag: (d: Drag | null) => void;
  setDropTarget: (t: DropTarget | null) => void;
  /** Adds a new node of `type` at `target` and selects it. */
  addNode: (type: NodeType, target: DropTarget) => void;
  moveNode: (id: string, target: DropTarget) => void;
  removeSelected: () => void;
  run: (cmd: Command) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null) => void;
  load: (doc: Project) => void;
  setSaveState: (s: SaveState) => void;
}
type Listener = (patch: unknown[], doc: Project) => void;
const listeners = new Set<Listener>();
export const onPatch = (l: Listener) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let history = new History(fitly);
const snap = (h: History) => ({ doc: h.doc, canUndo: h.canUndo, canRedo: h.canRedo });

export const useEditor = create<EditorState>((set, get) => ({
  doc: fitly,
  selectedId: null,
  selectedScreenId: fitly.screens[0]!.id,
  canUndo: false,
  canRedo: false,
  saveState: "saved",
  version: 0,
  rightTab: "inspector",
  view: "design",
  setView: (view) => set({ view, ...(view === "flow" ? { rightTab: "flow" } : {}) }),
  flowScreenId: null,
  selectFlowScreen: (flowScreenId) => set({ flowScreenId, rightTab: "flow" }),
  setRightTab: (rightTab) => set({ rightTab }),
  previewMode: "light",
  setPreviewMode: (previewMode) => set({ previewMode }),
  dragging: null,
  dropTarget: null,
  setDrag: (dragging) => set({ dragging, ...(dragging ? {} : { dropTarget: null }) }),
  setDropTarget: (t) => {
    const cur = get().dropTarget;
    if (cur?.parentId === t?.parentId && cur?.index === t?.index) return;
    set({ dropTarget: t });
  },
  addNode: (type, target) => {
    const doc = get().doc;
    const parent = findNode(doc, target.parentId);
    if (!parent) return;
    const node = createNode(type, collectNames(doc));
    get().run({
      type: "addNode",
      screenId: parent.screen.id,
      parentId: target.parentId,
      index: target.index,
      node,
    });
    get().select(node.id);
  },
  moveNode: (id, target) => {
    get().run({ type: "moveNode", nodeId: id, parentId: target.parentId, index: target.index });
    get().select(id);
  },
  removeSelected: () => {
    const id = get().selectedId;
    const f = id ? findNode(get().doc, id) : null;
    if (!id || !f?.parent) return;
    get().run({ type: "removeNode", nodeId: id });
    set({ selectedId: null });
  },
  run: (cmd) => {
    const r = history.run(cmd);
    set({ ...snap(history), saveState: "unsaved", version: get().version + 1 });
    for (const l of listeners) l(r.patch, history.doc);
  },
  undo: () => {
    const prev = history.doc;
    if (history.undo()) {
      set({ ...snap(history), saveState: "unsaved", version: get().version + 1 });
      const p = diffPatch(prev, history.doc);
      for (const l of listeners) l(p, history.doc);
    }
  },
  redo: () => {
    const prev = history.doc;
    if (history.redo()) {
      set({ ...snap(history), saveState: "unsaved", version: get().version + 1 });
      const p = diffPatch(prev, history.doc);
      for (const l of listeners) l(p, history.doc);
    }
  },
  select: (id) => {
    const f = id ? findNode(get().doc, id) : null;
    set({
      selectedId: id,
      ...(f ? { selectedScreenId: f.screen.id } : {}),
      ...(id ? { rightTab: "inspector" } : {}),
    });
  },
  load: (raw) => {
    // Documents saved before a schema addition lack its field: migrate fills the defaults.
    const doc = migrate(raw);
    history = new History(doc);
    set({
      ...snap(history),
      selectedId: null,
      selectedScreenId: doc.screens[0]?.id ?? "",
      saveState: "saved",
    });
  },
  setSaveState: (saveState) => set({ saveState }),
}));

export function resetEditor(doc: Project = fitly) {
  useEditor.getState().load(doc);
}

/** Variables an expression can read where the selection is: project state plus the screen's route params. */
export function useScopeVars(): StateVar[] {
  const doc = useEditor((s) => s.doc);
  const selectedId = useEditor((s) => s.selectedId);
  return useMemo(() => {
    const found = selectedId ? findNode(doc, selectedId) : undefined;
    if (!found) return doc.state;
    // Inside a list template the row's fields are readable too.
    const row = selectedId ? listScope(doc, selectedId) : undefined;
    return [
      ...doc.state,
      ...routeVars(found.screen.route),
      ...doc.dataSources.flatMap((d) =>
        dataVars(d.name, { loading: false, error: false, count: 0 }),
      ),
      ...formsOf(doc).flatMap((f) =>
        formVars(
          f.key,
          f.fields.map((x) => ({ name: x.name, value: "", error: "" })),
          false,
        ),
      ),
      ...(row ? itemVars(row.fields, row.rows[0]) : []),
    ];
  }, [doc, selectedId]);
}
