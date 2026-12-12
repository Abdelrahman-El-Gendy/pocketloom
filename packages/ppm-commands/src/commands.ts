import {
  type Action,
  type Capability,
  type Collection,
  collectionProblem,
  type DataSource,
  dataSourceProblem,
  type Edge,
  type Guard,
  hostProblem,
  type Links,
  normalizeRows,
  type PpmNode,
  type Project,
  type PropValue,
  type Screen,
  schemeProblem,
} from "@pocketloom/ppm";

export type Command =
  | { type: "addScreen"; screen: Screen; index?: number }
  | { type: "removeScreen"; screenId: string }
  | {
      type: "updateScreen";
      screenId: string;
      name?: string;
      route?: string;
      presentation?: "push" | "modal";
    }
  | { type: "setStartScreen"; screenId: string }
  | { type: "setNavigationType"; navType: "stack" | "tabs" | "drawer" }
  | { type: "setTabs"; tabs: Project["navigation"]["tabs"] }
  | { type: "setGuard"; screenId: string; guard: Guard | null }
  | { type: "setLinks"; links: Links | null }
  | { type: "addNode"; screenId: string; parentId: string; node: PpmNode; index?: number }
  | { type: "removeNode"; nodeId: string }
  | { type: "moveNode"; nodeId: string; parentId: string; index: number }
  | { type: "setProp"; nodeId: string; key: string; value: PropValue | undefined }
  | { type: "setLayout"; nodeId: string; layout: Record<string, PropValue> }
  | { type: "renameNode"; nodeId: string; name: string }
  | { type: "setThemeToken"; key: string; value: string | undefined }
  | { type: "addVariable"; variable: Project["state"][number] }
  | {
      type: "updateVariable";
      name: string;
      varType?: Project["state"][number]["type"];
      initial?: PropValue;
    }
  | { type: "removeVariable"; name: string }
  | { type: "addEdge"; edge: Edge }
  | { type: "removeEdge"; edgeId: string }
  | { type: "toggleCapability"; capability: Capability["id"]; enabled: boolean }
  | { type: "setCapabilityReason"; capability: Capability["id"]; reason: string }
  | { type: "setEventActions"; nodeId: string; event: string; actions: Action[] }
  | { type: "addDataSource"; dataSource: DataSource }
  | { type: "removeDataSource"; dataSourceId: string }
  | { type: "updateDataSource"; dataSourceId: string; patch: Partial<Omit<DataSource, "id">> }
  | { type: "addCollection"; collection: Collection }
  | { type: "removeCollection"; collectionId: string }
  | {
      type: "updateCollection";
      collectionId: string;
      name?: string;
      fields?: Collection["fields"];
      rows?: Collection["rows"];
    }
  // internal: exact snapshot restore, used as the inverse of structural edits
  | { type: "restore"; doc: Project };

export interface JsonPatchOp {
  op: "add" | "remove" | "replace";
  path: string;
  value?: unknown;
}
export interface Result {
  doc: Project;
  inverse: Command;
  patch: JsonPatchOp[];
}

export class CommandError extends Error {}

const clone = <T>(v: T): T => structuredClone(v);

/** Visits every node of every screen. */
function eachNode(doc: Project, fn: (n: PpmNode) => void): void {
  const walk = (n: PpmNode) => {
    fn(n);
    for (const c of n.children) walk(c);
  };
  for (const s of doc.screens) walk(s.root);
}

export function findNode(
  doc: Project,
  id: string,
): { node: PpmNode; parent: PpmNode | null; screen: Screen; index: number } | null {
  for (const screen of doc.screens) {
    const walk = (
      n: PpmNode,
      parent: PpmNode | null,
      index: number,
    ): ReturnType<typeof findNode> => {
      if (n.id === id) return { node: n, parent, screen, index };
      for (let i = 0; i < n.children.length; i++) {
        const r = walk(n.children[i] as PpmNode, n, i);
        if (r) return r;
      }
      return null;
    };
    const r = walk(screen.root, null, 0);
    if (r) return r;
  }
  return null;
}

function need(doc: Project, id: string) {
  const f = findNode(doc, id);
  if (!f) throw new CommandError(`Node not found: ${id}`);
  return f;
}

/** Minimal JSON Patch: top-level-path granular diff (replace changed top-level keys / array items). */
export function diffPatch(a: unknown, b: unknown, path = "", depth = 0): JsonPatchOp[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  if (depth < 4 && isObj(a) && isObj(b)) {
    const ops: JsonPatchOp[] = [];
    for (const k of Object.keys(a)) {
      const p = `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`;
      if (!(k in b)) ops.push({ op: "remove", path: p });
      else ops.push(...diffPatch(a[k], b[k], p, depth + 1));
    }
    for (const k of Object.keys(b)) {
      if (!(k in a))
        ops.push({
          op: "add",
          path: `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`,
          value: b[k],
        });
    }
    return ops;
  }
  return [{ op: "replace", path, value: b }];
}

function mutate(doc: Project, cmd: Command): Project {
  const d = clone(doc);
  switch (cmd.type) {
    case "restore":
      return clone(cmd.doc);
    case "addScreen": {
      if (d.screens.some((s) => s.id === cmd.screen.id))
        throw new CommandError("Duplicate screen id");
      d.screens.splice(cmd.index ?? d.screens.length, 0, clone(cmd.screen));
      return d;
    }
    case "removeScreen": {
      const i = d.screens.findIndex((s) => s.id === cmd.screenId);
      if (i < 0) throw new CommandError("Screen not found");
      if (d.screens.length === 1) throw new CommandError("A project needs at least one screen");
      d.screens.splice(i, 1);
      d.navigation.edges = d.navigation.edges.filter(
        (e) => e.from !== cmd.screenId && e.to !== cmd.screenId,
      );
      d.navigation.tabs = d.navigation.tabs.filter((t) => t.screenId !== cmd.screenId);
      // A guard that redirected to the deleted screen has nowhere to send people: drop it.
      for (const s of d.screens) if (s.guard?.redirectTo === cmd.screenId) delete s.guard;
      if (d.navigation.startScreen === cmd.screenId) d.navigation.startScreen = d.screens[0]!.id;
      return d;
    }
    case "updateScreen": {
      const s = d.screens.find((x) => x.id === cmd.screenId);
      if (!s) throw new CommandError("Screen not found");
      if (cmd.name !== undefined) {
        if (!cmd.name.trim()) throw new CommandError("Screen name is required");
        s.name = cmd.name;
      }
      if (cmd.route !== undefined) {
        if (
          !/^\/([A-Za-z0-9_-]+|:[A-Za-z_][A-Za-z0-9_]*)(\/([A-Za-z0-9_-]+|:[A-Za-z_][A-Za-z0-9_]*))*$|^\/$/.test(
            cmd.route,
          )
        )
          throw new CommandError("Route must look like /name or /item/:id");
        if (d.screens.some((x) => x.id !== s.id && x.route === cmd.route))
          throw new CommandError(`Route ${cmd.route} is already used`);
        s.route = cmd.route;
      }
      if (cmd.presentation !== undefined) {
        if (cmd.presentation === "modal") {
          if (d.navigation.startScreen === s.id)
            throw new CommandError("The start screen can't be a modal");
          if (d.navigation.tabs.some((t) => t.screenId === s.id))
            throw new CommandError("A tab or menu screen can't be a modal");
          if (d.screens.some((x) => x.guard?.redirectTo === s.id))
            throw new CommandError("A guard redirects here, so it can't be a modal");
        }
        s.presentation = cmd.presentation;
      }
      return d;
    }
    case "setStartScreen": {
      if (!d.screens.some((s) => s.id === cmd.screenId)) throw new CommandError("Screen not found");
      if (d.screens.find((s) => s.id === cmd.screenId)?.presentation === "modal")
        throw new CommandError("A modal can't be the start screen");
      d.navigation.startScreen = cmd.screenId;
      return d;
    }
    case "setNavigationType": {
      d.navigation.type = cmd.navType;
      return d;
    }
    case "setTabs": {
      const seen = new Set<string>();
      for (const t of cmd.tabs) {
        if (!d.screens.some((s) => s.id === t.screenId))
          throw new CommandError("Tab screen not found");
        if (seen.has(t.screenId)) throw new CommandError("A screen can be a tab only once");
        if (d.screens.find((s) => s.id === t.screenId)?.presentation === "modal")
          throw new CommandError("A modal can't be a tab or menu screen");
        seen.add(t.screenId);
      }
      d.navigation.tabs = clone(cmd.tabs);
      return d;
    }
    case "setGuard": {
      const s = d.screens.find((x) => x.id === cmd.screenId);
      if (!s) throw new CommandError("Screen not found");
      if (cmd.guard === null) {
        delete s.guard;
        return d;
      }
      if (!cmd.guard.when.trim()) throw new CommandError("A guard needs a condition");
      const to = d.screens.find((x) => x.id === cmd.guard?.redirectTo);
      if (!to) throw new CommandError("Redirect screen not found");
      if (to.id === s.id) throw new CommandError("A screen can't redirect to itself");
      if (to.presentation === "modal") throw new CommandError("A guard can't redirect to a modal");
      s.guard = clone(cmd.guard);
      return d;
    }
    case "setLinks": {
      if (cmd.links === null) {
        delete d.navigation.links;
        return d;
      }
      const scheme = cmd.links.scheme.trim().toLowerCase();
      const bad = schemeProblem(scheme);
      if (bad) throw new CommandError(bad);
      const hosts = [...new Set(cmd.links.hosts.map((h) => h.trim().toLowerCase()))].filter(
        Boolean,
      );
      for (const h of hosts) {
        const p = hostProblem(h);
        if (p) throw new CommandError(p);
      }
      if (hosts.length > 10) throw new CommandError("At most 10 hosts");
      d.navigation.links = { scheme, hosts };
      return d;
    }
    case "addNode": {
      const p = need(d, cmd.parentId);
      if (p.screen.id !== cmd.screenId) throw new CommandError("Parent not in screen");
      if (findNode(d, cmd.node.id)) throw new CommandError("Duplicate node id");
      p.node.children.splice(cmd.index ?? p.node.children.length, 0, clone(cmd.node));
      return d;
    }
    case "removeNode": {
      const f = need(d, cmd.nodeId);
      if (!f.parent) throw new CommandError("Cannot remove screen root");
      f.parent.children.splice(f.index, 1);
      return d;
    }
    case "moveNode": {
      const f = need(d, cmd.nodeId);
      if (!f.parent) throw new CommandError("Cannot move root");
      const target = need(d, cmd.parentId);
      if (findNode({ ...d, screens: [{ ...f.screen, root: f.node }] } as Project, cmd.parentId))
        throw new CommandError("Cannot move node into itself");
      const [n] = f.parent.children.splice(f.index, 1);
      target.node.children.splice(
        Math.min(cmd.index, target.node.children.length),
        0,
        n as PpmNode,
      );
      return d;
    }
    case "setProp": {
      const n = need(d, cmd.nodeId).node;
      if (cmd.value === undefined) delete n.props[cmd.key];
      else n.props[cmd.key] = cmd.value;
      return d;
    }
    case "setLayout": {
      const n = need(d, cmd.nodeId).node;
      Object.assign(n.props, cmd.layout);
      return d;
    }
    case "renameNode": {
      if (!cmd.name) throw new CommandError("Empty name");
      need(d, cmd.nodeId).node.name = cmd.name;
      return d;
    }
    case "setThemeToken": {
      if (cmd.value === undefined) delete d.theme.tokens[cmd.key];
      else d.theme.tokens[cmd.key] = cmd.value;
      return d;
    }
    case "addVariable": {
      const v = cmd.variable;
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v.name)) throw new CommandError("Invalid variable name");
      if (d.state.some((x) => x.name === v.name)) throw new CommandError("Duplicate variable");
      if (v.initial !== null && typeof v.initial !== v.type)
        throw new CommandError(`Initial value must be a ${v.type}`);
      d.state.push(clone(v));
      return d;
    }
    case "updateVariable": {
      const v = d.state.find((x) => x.name === cmd.name);
      if (!v) throw new CommandError(`Variable not found: ${cmd.name}`);
      const type = cmd.varType ?? v.type;
      // Changing the type resets the initial value unless a matching one is given.
      const initial = cmd.initial !== undefined ? cmd.initial : cmd.varType ? null : v.initial;
      if (initial !== null && typeof initial !== type)
        throw new CommandError(`Initial value must be a ${type}`);
      v.type = type;
      v.initial = initial;
      return d;
    }
    case "removeVariable": {
      if (!d.state.some((x) => x.name === cmd.name))
        throw new CommandError(`Variable not found: ${cmd.name}`);
      d.state = d.state.filter((x) => x.name !== cmd.name);
      return d;
    }
    case "addEdge": {
      if (d.navigation.edges.some((e) => e.id === cmd.edge.id))
        throw new CommandError("Duplicate edge");
      d.navigation.edges.push(clone(cmd.edge));
      return d;
    }
    case "removeEdge": {
      const i = d.navigation.edges.findIndex((e) => e.id === cmd.edgeId);
      if (i < 0) throw new CommandError("Edge not found");
      d.navigation.edges.splice(i, 1);
      return d;
    }
    case "toggleCapability": {
      const c = d.capabilities.find((x) => x.id === cmd.capability);
      if (c) c.enabled = cmd.enabled;
      else d.capabilities.push({ id: cmd.capability, enabled: cmd.enabled });
      return d;
    }
    case "setCapabilityReason": {
      const reason = cmd.reason.trim();
      const c = d.capabilities.find((x) => x.id === cmd.capability);
      if (c) {
        if (reason) c.reason = reason;
        else delete c.reason;
      } else if (reason) d.capabilities.push({ id: cmd.capability, enabled: false, reason });
      return d;
    }
    case "addDataSource": {
      if (d.dataSources.some((x) => x.id === cmd.dataSource.id))
        throw new CommandError(`Data source id ${cmd.dataSource.id} is taken`);
      const problem = dataSourceProblem(cmd.dataSource, d);
      if (problem) throw new CommandError(problem);
      d.dataSources.push(clone(cmd.dataSource));
      return d;
    }
    case "removeDataSource": {
      const s = d.dataSources.find((x) => x.id === cmd.dataSourceId);
      if (!s) throw new CommandError(`No data source ${cmd.dataSourceId}`);
      d.dataSources = d.dataSources.filter((x) => x !== s);
      // Lists and fetch actions that used it fall back to nothing instead of pointing at nothing.
      eachNode(d, (n) => {
        if (n.type === "List" && n.props.source === s.name) n.props.source = "";
        for (const [ev, acts] of Object.entries(n.events)) {
          const kept = acts.filter((a) => !(a.type === "fetch" && a.source === s.name));
          if (kept.length === 0) delete n.events[ev];
          else n.events[ev] = kept;
        }
      });
      return d;
    }
    case "updateDataSource": {
      const s = d.dataSources.find((x) => x.id === cmd.dataSourceId);
      if (!s) throw new CommandError(`No data source ${cmd.dataSourceId}`);
      const oldName = s.name;
      Object.assign(s, clone(cmd.patch));
      // Sample rows always follow the declared fields, as collection rows do.
      s.sample = normalizeRows(s.fields, s.sample);
      const problem = dataSourceProblem(s, d);
      if (problem) throw new CommandError(problem);
      if (s.name !== oldName) {
        // `$data.<old>.loading` in any expression follows the rename.
        const re = new RegExp(`\\$data\\.${oldName}\\.(loading|error|count)`, "g");
        const fix = (v: string) => v.replace(re, `$data.${s.name}.$1`);
        const fixAction = (a: Action) => {
          if (a.type === "fetch") {
            if (a.source === oldName) a.source = s.name;
            for (const f of [...(a.onSuccess ?? []), ...(a.onError ?? [])]) fixAction(f);
          } else if (a.type === "setState") a.value = fix(a.value);
          else if (a.type === "navigate" && a.args)
            for (const k of Object.keys(a.args)) a.args[k] = fix(a.args[k]!);
        };
        eachNode(d, (n) => {
          if (n.type === "List" && n.props.source === oldName) n.props.source = s.name;
          for (const [k, v] of Object.entries(n.props))
            if (typeof v === "string" && v.startsWith("=")) n.props[k] = fix(v);
          for (const acts of Object.values(n.events)) for (const a of acts) fixAction(a);
        });
        for (const sc of d.screens) if (sc.guard) sc.guard.when = fix(sc.guard.when);
      }
      return d;
    }
    case "addCollection": {
      const problem = collectionProblem(cmd.collection, d.collections);
      if (problem) throw new CommandError(problem);
      if (d.dataSources.some((x) => x.name.toLowerCase() === cmd.collection.name.toLowerCase()))
        throw new CommandError(`"${cmd.collection.name}" is already a data source.`);
      d.collections.push(clone(cmd.collection));
      return d;
    }
    case "removeCollection": {
      const c = d.collections.find((x) => x.id === cmd.collectionId);
      if (!c) throw new CommandError(`No collection ${cmd.collectionId}`);
      d.collections = d.collections.filter((x) => x !== c);
      // Lists that read it fall back to no source instead of pointing at nothing.
      eachNode(d, (n) => {
        if (n.type === "List" && n.props.source === c.name) n.props.source = "";
      });
      return d;
    }
    case "updateCollection": {
      const c = d.collections.find((x) => x.id === cmd.collectionId);
      if (!c) throw new CommandError(`No collection ${cmd.collectionId}`);
      const oldName = c.name;
      if (cmd.name !== undefined) c.name = cmd.name;
      if (cmd.fields) c.fields = clone(cmd.fields);
      // Rows always follow the declared fields: dropped fields lose their column, new ones start at zero.
      c.rows = normalizeRows(c.fields, clone(cmd.rows ?? c.rows));
      const problem = collectionProblem(c, d.collections);
      if (problem) throw new CommandError(problem);
      if (d.dataSources.some((x) => x.name.toLowerCase() === c.name.toLowerCase()))
        throw new CommandError(`"${c.name}" is already a data source.`);
      if (c.name !== oldName)
        eachNode(d, (n) => {
          if (n.type === "List" && n.props.source === oldName) n.props.source = c.name;
        });
      return d;
    }
    case "setEventActions": {
      const n = need(d, cmd.nodeId).node;
      if (cmd.actions.length === 0) delete n.events[cmd.event];
      else n.events[cmd.event] = clone(cmd.actions);
      return d;
    }
  }
}

/** Apply a command. Inverse is an exact restore of the prior document, so undo is lossless by construction. */
export function apply(doc: Project, cmd: Command): Result {
  const next = mutate(doc, cmd);
  return { doc: next, inverse: { type: "restore", doc: clone(doc) }, patch: diffPatch(doc, next) };
}

export class History {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  constructor(public doc: Project) {}
  run(cmd: Command): Result {
    const r = apply(this.doc, cmd);
    this.undoStack.push(r.inverse);
    this.redoStack = [];
    this.doc = r.doc;
    return r;
  }
  undo(): boolean {
    const inv = this.undoStack.pop();
    if (!inv) return false;
    const r = apply(this.doc, inv);
    this.redoStack.push(r.inverse);
    this.doc = r.doc;
    return true;
  }
  redo(): boolean {
    const c = this.redoStack.pop();
    if (!c) return false;
    const r = apply(this.doc, c);
    this.undoStack.push(r.inverse);
    this.doc = r.doc;
    return true;
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
}
