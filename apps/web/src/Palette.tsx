import { getSpec, paletteGroups } from "@pocketloom/component-specs";
import type { NodeType } from "@pocketloom/ppm";
import { defaultTarget } from "./dnd";
import { useEditor } from "./store";

/** Component palette: drag onto the canvas, or press Enter/click to add at the selection. */
export function Palette() {
  const addNode = useEditor((s) => s.addNode);
  const add = (type: NodeType) => {
    const { doc, selectedId, selectedScreenId } = useEditor.getState();
    const t = defaultTarget(doc, selectedId, selectedScreenId);
    if (t) addNode(type, t);
  };
  return (
    <section aria-label="Components" data-testid="palette">
      <h2>Components</h2>
      {paletteGroups.map((g) => (
        <fieldset key={g.title} className="palette-group">
          <legend>{g.title}</legend>
          <ul className="palette-grid">
            {g.types.map((type) => (
              <li key={type}>
                <button
                  type="button"
                  className="palette-item"
                  draggable
                  title={`${getSpec(type).label}: drag onto the canvas or press Enter to add`}
                  data-palette-type={type}
                  onClick={() => add(type)}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData("text/plain", type);
                    useEditor.getState().setDrag({ kind: "new", type });
                  }}
                  onDragEnd={() => useEditor.getState().setDrag(null)}
                >
                  {getSpec(type).label}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
    </section>
  );
}
