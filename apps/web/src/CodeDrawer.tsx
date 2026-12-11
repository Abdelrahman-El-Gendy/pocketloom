import { composeTarget } from "@pocketloom/codegen-compose";
import { generate } from "@pocketloom/codegen-core";
import { useMemo, useState } from "react";
import { highlightKotlin } from "./highlight";
import { useEditor } from "./store";

export function CodeDrawer() {
  const doc = useEditor((s) => s.doc);
  const files = useMemo(() => {
    try {
      return generate(composeTarget, doc);
    } catch {
      return new Map<string, string>();
    }
  }, [doc]);
  const names = [...files.keys()].filter((k) => k.endsWith(".kt"));
  const [file, setFile] = useState<string | null>(null);
  const active =
    file && files.has(file) ? file : (names.find((n) => n.includes("screens/")) ?? names[0] ?? "");
  return (
    <div className="drawer" data-testid="code-drawer">
      <select
        aria-label="Generated file"
        className="pl-input"
        value={active}
        onChange={(e) => setFile(e.target.value)}
      >
        {names.map((n) => (
          <option key={n} value={n}>
            {n.split("/").slice(-2).join("/")}
          </option>
        ))}
      </select>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable code region must be keyboard focusable */}
      <pre data-testid="code-view" tabIndex={0}>
        {highlightKotlin(files.get(active) ?? "")}
      </pre>
    </div>
  );
}
