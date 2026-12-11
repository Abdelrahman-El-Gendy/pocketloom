import { Button, IconButton, TreeView, type TreeItem } from "@pocketloom/ui";
import { lint } from "@pocketloom/flow-lint";
import { useEffect, useMemo, useState } from "react";
import { Canvas } from "./Canvas";
import { CodeDrawer } from "./CodeDrawer";
import { Inspector } from "./Inspector";
import { useEditor } from "./store";
import { useSync } from "./sync";
import type { PpmNode } from "@pocketloom/ppm";

const toItem = (n: PpmNode): TreeItem => ({ id: n.id, label: `${n.name} · ${n.type}`, children: n.children.map(toItem) });
const SAVE_LABEL = { saved: "Saved", saving: "Saving…", unsaved: "Unsaved changes", offline: "Offline — will retry", error: "Save failed" } as const;

export function Editor() {
  const { doc, selectedId, canUndo, canRedo, undo, redo, select, saveState } = useEditor();
  const [drawer, setDrawer] = useState(true);
  useSync();
  const issues = useMemo(() => lint(doc), [doc]);
  const tree = useMemo(() => doc.screens.map((s) => ({ id: s.root.id, label: s.name, children: s.root.children.map(toItem) })), [doc]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [undo, redo]);
  return (
    <div className="shell">
      <header className="topbar">
        <strong>Pocketloom</strong><span className="muted">{doc.name}</span>
        <span className="spacer" />
        <span data-testid="save-state" className="muted" role="status">{SAVE_LABEL[saveState]}</span>
        <IconButton label="Undo" disabled={!canUndo} onClick={undo}>↶</IconButton>
        <IconButton label="Redo" disabled={!canRedo} onClick={redo}>↷</IconButton>
        <Button onClick={() => setDrawer((d) => !d)} aria-pressed={drawer}>Code</Button>
      </header>
      <nav className="rail" aria-label="Layers">
        <h2>Layers</h2>
        <TreeView items={tree} selectedId={selectedId} onSelect={select} />
        <h2>Flow lint ({issues.length})</h2>
        <ul className="lint">{issues.map((i, k) => <li key={`${i.rule}${k}`} data-severity={i.severity}>{i.message}</li>)}</ul>
      </nav>
      <main className="main"><Canvas /></main>
      <Inspector />
      {drawer && <section className="bottom" aria-label="Code"><CodeDrawer /></section>}
    </div>
  );
}
