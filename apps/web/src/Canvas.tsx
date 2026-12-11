import { DEVICE, ScreenView } from "@pocketloom/renderer-web";
import { useRef, useState } from "react";
import { useEditor } from "./store";

export function Canvas() {
  const doc = useEditor((s) => s.doc);
  const selectedId = useEditor((s) => s.selectedId);
  const select = useEditor((s) => s.select);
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
    >
      <div
        className="canvas-world"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
      >
        {doc.screens.map((s) => (
          <div key={s.id} className="frame-wrap" style={{ width: DEVICE.width + 20 }}>
            <div className="frame-label">{s.name}</div>
            <ScreenView screen={s} doc={doc} ctx={{ selectedId, onSelect: select }} />
          </div>
        ))}
      </div>
      <div className="zoom-badge" aria-live="polite">
        {Math.round(view.k * 100)}%
      </div>
    </div>
  );
}
