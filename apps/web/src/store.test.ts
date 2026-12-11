import { findNode } from "@pocketloom/ppm-commands";
import { beforeEach, expect, it } from "vitest";
import { resetEditor, useEditor } from "./store";

beforeEach(() => resetEditor());
it("runs a command, then undo and redo", () => {
  const s = useEditor.getState();
  s.run({ type: "setProp", nodeId: "nd_home_t", key: "text", value: "Hello" });
  expect(findNode(useEditor.getState().doc, "nd_home_t")!.node.props.text).toBe("Hello");
  expect(useEditor.getState().canUndo).toBe(true);
  useEditor.getState().undo();
  expect(findNode(useEditor.getState().doc, "nd_home_t")!.node.props.text).toBe("Welcome back!");
  useEditor.getState().redo();
  expect(findNode(useEditor.getState().doc, "nd_home_t")!.node.props.text).toBe("Hello");
});
it("selecting a node updates the current screen", () => {
  useEditor.getState().select("nd_st_t");
  expect(useEditor.getState().selectedScreenId).toBe("scr_stats");
});

it("opens a project saved before collections existed", () => {
  const { collections: _c, ...old } = structuredClone(useEditor.getState().doc);
  useEditor.getState().load(old as never);
  expect(useEditor.getState().doc.collections).toEqual([]);
});
it("adding a collection is undoable", () => {
  const s = useEditor.getState();
  s.run({
    type: "addCollection",
    collection: {
      id: "col_t",
      name: "tasks",
      fields: [{ name: "title", type: "string" }],
      rows: [],
    },
  });
  expect(useEditor.getState().doc.collections).toHaveLength(1);
  useEditor.getState().undo();
  expect(useEditor.getState().doc.collections).toHaveLength(0);
});
