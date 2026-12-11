import { lint } from "@pocketloom/flow-lint";
import type { PpmNode } from "@pocketloom/ppm";
import { Button, Dialog, IconButton, Tabs, type TreeItem, TreeView } from "@pocketloom/ui";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "./api";
import { Canvas } from "./Canvas";
import { CapabilitiesPanel } from "./CapabilitiesPanel";
import { CodeDrawer } from "./CodeDrawer";
import { useChrome } from "./chrome";
import { DataPanel } from "./DataPanel";
import { downloadZip } from "./exportZip";
import { FlowPanel } from "./FlowPanel";
import { FlowView } from "./FlowView";
import { Inspector } from "./Inspector";
import { PairingQr } from "./PairingQr";
import { Palette } from "./Palette";
import { Simulator } from "./Simulator";
import { StatePanel } from "./StatePanel";
import { useEditor } from "./store";
import { useSync } from "./sync";
import { ThemePanel } from "./ThemePanel";

const toItem = (n: PpmNode): TreeItem => ({
  id: n.id,
  label: `${n.name} · ${n.type}`,
  children: n.children.map(toItem),
});
/** The server address inside a pairing link, for display. */
const pairServer = (link: string): string => {
  try {
    return new URL(link.replace(/^pocketloom:/, "https:")).searchParams.get("s") ?? "";
  } catch {
    return "";
  }
};

const SAVE_LABEL = {
  saved: "Saved",
  saving: "Saving…",
  unsaved: "Unsaved changes",
  offline: "Offline — will retry",
  error: "Save failed",
} as const;

export function Editor() {
  const { doc, selectedId, canUndo, canRedo, undo, redo, select, saveState } = useEditor();
  const [drawer, setDrawer] = useState(true);
  const { projectId } = useParams();
  const nav = useNavigate();
  const [user, setUser] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ code: string; pairUrl: string; wsUrl: string } | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  useSync();
  const chrome = useChrome();
  const rightTab = useEditor((s) => s.rightTab);
  const setRightTab = useEditor((s) => s.setRightTab);
  const view = useEditor((s) => s.view);
  const setView = useEditor((s) => s.setView);
  useEffect(() => {
    api
      .me()
      .then((u) => setUser(u.email))
      .catch(() => setUser(null));
  }, []);
  const issues = useMemo(() => lint(doc), [doc]);
  const tree = useMemo(
    () =>
      doc.screens.map((s) => ({
        id: s.root.id,
        label: s.name,
        children: s.root.children.map(toItem),
      })),
    [doc],
  );
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const t = e.target as HTMLElement;
      const typing = t.closest?.("input, textarea, select, [contenteditable='true']");
      if (!mod && !typing && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        useEditor.getState().removeSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [undo, redo]);
  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">Pocketloom</span>
        {user && (
          <Link to="/projects" data-testid="to-projects">
            Projects
          </Link>
        )}
        <span className="muted">{doc.name}</span>
        <span className="spacer" />
        <span data-testid="save-state" data-state={saveState} className="save-state" role="status">
          {SAVE_LABEL[saveState]}
        </span>
        <IconButton
          label={chrome.mode === "light" ? "Switch to dark theme" : "Switch to light theme"}
          onClick={chrome.toggleMode}
        >
          {chrome.mode === "light" ? "☾" : "☀"}
        </IconButton>
        <IconButton
          label={
            chrome.density === "comfortable" ? "Use compact density" : "Use comfortable density"
          }
          onClick={chrome.toggleDensity}
        >
          ⇕
        </IconButton>
        <IconButton label="Undo" disabled={!canUndo} onClick={undo}>
          ↶
        </IconButton>
        <IconButton label="Redo" disabled={!canRedo} onClick={redo}>
          ↷
        </IconButton>
        {projectId ? (
          <Button
            onClick={async () => {
              try {
                setPreview(await api.createPreview(projectId));
              } catch {
                setNotice("Could not start a preview session.");
              }
            }}
          >
            Preview on device
          </Button>
        ) : user ? (
          <Button
            onClick={async () => {
              try {
                const p = await api.createProject(doc);
                nav(`/p/${p.id}`);
              } catch {
                setNotice("Could not save to the cloud.");
              }
            }}
          >
            Save to cloud
          </Button>
        ) : (
          <Link to="/login">Sign in</Link>
        )}
        <fieldset className="seg" aria-label="View">
          {(["design", "flow", "run"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className="pl-btn"
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v === "design" ? "Design" : v === "flow" ? "Flow" : "Run"}
            </button>
          ))}
        </fieldset>
        <Button
          onClick={() => {
            const errors = issues.filter((i) => i.severity === "error").length;
            const name = downloadZip(doc);
            setNotice(
              errors
                ? `Exported ${name}, but ${errors} error${errors === 1 ? "" : "s"} in the flow lint may stop it from building.`
                : `Exported ${name}.`,
            );
          }}
        >
          Export ZIP
        </Button>
        <Button onClick={() => setDrawer((d) => !d)} aria-pressed={drawer}>
          Code
        </Button>
      </header>
      <nav className="rail" aria-label="Layers">
        <Palette />
        <h2>Layers</h2>
        <TreeView items={tree} selectedId={selectedId} onSelect={select} />
        <h2>Flow lint ({issues.length})</h2>
        <ul className="lint">
          {issues.map((i) => (
            <li
              key={`${i.rule}:${i.screenId ?? ""}:${i.nodeId ?? ""}:${i.edgeId ?? ""}:${i.message}`}
              data-severity={i.severity}
            >
              {i.message}
            </li>
          ))}
        </ul>
      </nav>
      <main className="main">
        {view === "flow" ? <FlowView /> : view === "run" ? <Simulator /> : <Canvas />}
      </main>
      <aside className="side" aria-label="Properties">
        <Tabs
          value={rightTab}
          onValueChange={setRightTab}
          tabs={[
            { value: "inspector", label: "Inspector", content: <Inspector /> },
            { value: "state", label: "State", content: <StatePanel /> },
            { value: "data", label: "Data", content: <DataPanel /> },
            { value: "flow", label: "Flow", content: <FlowPanel /> },
            { value: "access", label: "Access", content: <CapabilitiesPanel /> },
            { value: "theme", label: "Theme", content: <ThemePanel /> },
          ]}
        />
      </aside>
      <Dialog
        open={preview !== null}
        onOpenChange={(o) => !o && setPreview(null)}
        title="Preview on device"
      >
        {preview && <PairingQr value={preview.pairUrl} />}
        <p>Scan this with the Pocketloom companion app, or type the code (valid 10 minutes):</p>
        <p data-testid="preview-code" className="pair-code">
          {preview?.code}
        </p>
        <p className="muted" data-testid="pair-server">
          Server the phone will connect to: {preview ? pairServer(preview.pairUrl) : ""}. A real
          phone needs the server's LAN address (set PUBLIC_API_URL on the server).
        </p>
      </Dialog>
      {notice && (
        <div role="alert">
          <button type="button" className="pl-toast" onClick={() => setNotice(null)}>
            {notice}
          </button>
        </div>
      )}
      {drawer && (
        <section className="bottom" aria-label="Code">
          <CodeDrawer />
        </section>
      )}
    </div>
  );
}
