import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { api } from "./api";
import { onPatch, resetEditor, useEditor } from "./store";
import { SyncEngine } from "./syncEngine";

/** Loads the server project from the route and autosaves command patches to it. */
export function useSync() {
  const { projectId } = useParams();
  const engine = useRef<SyncEngine | null>(null);
  useEffect(() => {
    if (!projectId) return;
    let off: (() => void) | undefined;
    let dead = false;
    void (async () => {
      try {
        const p = await api.getProject(projectId);
        if (dead) return;
        resetEditor(p.doc);
        const e = new SyncEngine({
          api,
          projectId,
          rev: p.rev,
          setState: (s) => useEditor.getState().setSaveState(s),
          reload: (d) => resetEditor(d),
        });
        engine.current = e;
        off = onPatch((ops) => e.push(ops));
      } catch {
        useEditor.getState().setSaveState("error");
      }
    })();
    return () => {
      dead = true;
      off?.();
      engine.current?.stop();
    };
  }, [projectId]);
}
