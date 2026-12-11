import { DEVICE, ScreenView } from "@pocketloom/renderer-web";
import { useRef, useState } from "react";
import { computeDrop, type Drag } from "./dnd";
import { useEditor } from "./store";

export function Canvas() {
  const doc = useEditor((s) => s.doc);
  const selectedId = useEditor((s) => s.selectedId);
  const select = useEditor((s) => s.select);
  const previewMode = useEditor((s) => s.previewMode);
  const dragging = useEditor((s) => s.dragging);
  const dropTarget = useEditor((s) => s.dropTarget);
  const rectOf = (id: string) => {
    const el = document.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
    return el ? el.getBoundingClientRect() : null;
  };
  const hoveredNodeId = (e: React.DragEvent): string | null => {
    const el = (e.target as HTMLElement).closest?.("[data-node-id]");
    if (el) return el.getAttribute("data-node-id");
    const frame = (e.target as HTMLElement).closest?.("[data-screen-id]");
    const sid = frame?.getAttribute("data-screen-id");
    return doc.screens.find((s) => s.id === sid)?.root.id ?? null;
  };
  const [view, setView] = useState({ x: 40, y: 40, k: 0.6 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      data-testid="canvas"
      className="canvas"
      role="application"
      aria-label="Design canvas"
      onWheel={(e) => {
        if (e.ctrlKey || e.metaKey)
          setView((v) => ({ ...v, k: Math.min(2, Math.max(0.2, v.k - e.deltaY * 0.002)) }));
        else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          drag.current = { x: e.clientX, y: e.clientY };
          select(null);
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setView((v) => ({ ...v, x: v.x + e.clientX - d.x, y: v.y + e.clientY - d.y }));
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onDragStart={(e) => {
        const id = (e.target as HTMLElement)
          .closest?.("[data-node-id]")
          ?.getAttribute("data-node-id");
        if (!id) return;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
        const d: Drag = { kind: "move", id };
        useEditor.getState().setDrag(d);
      }}
      onDragOver={(e) => {
        const d = useEditor.getState().dragging;
        if (!d) return;
        const hover = hoveredNodeId(e);
        const t = hover ? computeDrop(doc, d, hover, { x: e.clientX, y: e.clientY }, rectOf) : null;
        useEditor.getState().setDropTarget(t);
        if (t) {
          e.preventDefault(); // marks this position as a valid drop
          e.dataTransfer.dropEffect = d.kind === "new" ? "copy" : "move";
        }
      }}
      onDrop={(e) => {
        const st = useEditor.getState();
        const d = st.dragging;
        const t = st.dropTarget;
        st.setDrag(null);
        if (!d || !t) return;
        e.preventDefault();
        if (d.kind === "new") st.addNode(d.type, t);
        else st.moveNode(d.id, t);
      }}
      onDragEnd={() => useEditor.getState().setDrag(null)}
    >
      <div
        className="canvas-world"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
      >
        {doc.screens.map((s) => (
          <div key={s.id} className="frame-wrap" style={{ width: DEVICE.width + 20 }}>
            <div className="frame-label">{s.name}</div>
            <ScreenView
              screen={s}
              doc={doc}
              ctx={{
                selectedId,
                onSelect: select,
                editing: true,
                mode: previewMode,
                drop: dragging ? dropTarget : null,
              }}
            />
          </div>
        ))}
      </div>
      <div className="zoom-badge" aria-live="polite">
        {Math.round(view.k * 100)}%
      </div>
    </div>
  );
}
