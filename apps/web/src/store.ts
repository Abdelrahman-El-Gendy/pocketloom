import { fitly, type Project } from "@pocketloom/ppm";
import { type Command, diffPatch, findNode, History } from "@pocketloom/ppm-commands";
import { create } from "zustand";

export type SaveState = "saved" | "saving" | "offline" | "error" | "unsaved";
export interface EditorState {
  doc: Project;
  selectedId: string | null;
  selectedScreenId: string;
  canUndo: boolean;
  canRedo: boolean;
  saveState: SaveState;
  version: number;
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
    set({ selectedId: id, ...(f ? { selectedScreenId: f.screen.id } : {}) });
  },
  load: (doc) => {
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
