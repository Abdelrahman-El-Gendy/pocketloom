import {
  check,
  evaluate,
  initialEnv,
  parse,
  routeVars,
  type StateVar,
  zeroOf,
} from "@pocketloom/expression";
import type { Action, Capability, PpmNode, Project } from "@pocketloom/ppm";

type Value = string | number | boolean;

export interface Frame {
  screenId: string;
  /** Route parameters passed by the navigate action that opened this screen. */
  args: Record<string, string>;
}

export interface Prompt {
  capability: Capability["id"];
  reason: string;
}

/** A running app: state values, the back stack, permission answers and a log of what the actions did. */
export interface Sim {
  vars: Record<string, Value>;
  stack: Frame[];
  permissions: Record<string, "granted" | "denied">;
  /** A permission dialog waiting for the user (the app is blocked until it is answered). */
  prompt: Prompt | null;
  log: string[];
}

const MAX_LOG = 50;
const say = (sim: Sim, line: string): Sim => ({ ...sim, log: [...sim.log, line].slice(-MAX_LOG) });

export function createSim(doc: Project): Sim {
  const start = doc.screens.find((s) => s.id === doc.navigation.startScreen) ?? doc.screens[0];
  return {
    vars: initialEnv(doc.state),
    stack: start ? [{ screenId: start.id, args: {} }] : [],
    permissions: {},
    prompt: null,
    log: [],
  };
}

export const currentFrame = (sim: Sim): Frame | undefined => sim.stack[sim.stack.length - 1];
export const canGoBack = (sim: Sim): boolean => sim.stack.length > 1;

/** The variables an expression on the current screen can read, with their live values. */
export function liveVars(doc: Project, sim: Sim): StateVar[] {
  const frame = currentFrame(sim);
  const screen = doc.screens.find((s) => s.id === frame?.screenId);
  const state: StateVar[] = doc.state.map((v) => ({
    ...v,
    initial: sim.vars[v.name] ?? zeroOf(v.type),
  }));
  const route = screen
    ? routeVars(screen.route).map((v) => ({ ...v, initial: frame?.args[v.name.slice(6)] ?? "" }))
    : [];
  return [...state, ...route];
}

/** Values of the list row an event came from, keyed by field name. */
export type ItemValues = Record<string, string | number | boolean | null>;

const envOf = (vars: readonly StateVar[]) => initialEnv(vars);

function findNode(doc: Project, id: string): PpmNode | undefined {
  const visit = (n: PpmNode): PpmNode | undefined =>
    n.id === id ? n : n.children.map(visit).find(Boolean);
  for (const s of doc.screens) {
    const f = visit(s.root);
    if (f) return f;
  }
  return undefined;
}

/** Evaluates an expression against the live variables; on any problem returns the reason instead of throwing. */
function evalExpr(
  src: string,
  vars: readonly StateVar[],
): { ok: true; value: Value; type: string } | { ok: false; error: string } {
  const c = check(src, vars);
  if (!c.ok) return { ok: false, error: c.message };
  try {
    return { ok: true, value: evaluate(parse(src), envOf(vars)), type: c.type };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "evaluation failed" };
  }
}

function run(doc: Project, sim: Sim, a: Action, where: string, item: ItemValues = {}): Sim {
  // Inside a list row, the row's fields are readable as $item.<field>.
  const vars = [
    ...liveVars(doc, sim),
    ...Object.entries(item).map(([k, v]) => ({
      name: `item.${k}`,
      type: (typeof v === "number"
        ? "number"
        : typeof v === "boolean"
          ? "boolean"
          : "string") as StateVar["type"],
      initial: v,
    })),
  ];
  switch (a.type) {
    case "setState": {
      const v = doc.state.find((x) => x.name === a.variable);
      if (!v) return say(sim, `${where}: unknown variable ${a.variable || "(none)"}`);
      const r = evalExpr(a.value, vars);
      if (!r.ok) return say(sim, `${where}: ${r.error}`);
      if (r.type !== "any" && r.type !== v.type)
        return say(sim, `${where}: ${a.variable} is a ${v.type} but the value is a ${r.type}`);
      return say(
        { ...sim, vars: { ...sim.vars, [v.name]: r.value } },
        `${a.variable} = ${String(r.value)}`,
      );
    }
    case "navigate": {
      const target = doc.screens.find((s) => s.id === a.to);
      if (!target) return say(sim, `${where}: navigates to a missing screen`);
      const args: Record<string, string> = {};
      for (const [k, src] of Object.entries(a.args ?? {})) {
        const r = evalExpr(src, vars);
        if (r.ok) args[k] = String(r.value);
        else sim = say(sim, `${where}: argument ${k}: ${r.error}`);
      }
      const shown = Object.keys(args).length ? ` ${JSON.stringify(args)}` : "";
      return say(
        { ...sim, stack: [...sim.stack, { screenId: target.id, args }] },
        `→ ${target.route}${shown}`,
      );
    }
    case "goBack":
      return canGoBack(sim)
        ? say({ ...sim, stack: sim.stack.slice(0, -1) }, "← back")
        : say(sim, "← back (already at the first screen)");
    case "requestPermission": {
      const id = a.capability as Capability["id"];
      const cap = doc.capabilities.find((c) => c.id === id);
      if (!cap?.enabled) return say(sim, `${where}: ${a.capability} is not enabled`);
      if (sim.permissions[id]) return say(sim, `${id} already ${sim.permissions[id]}`);
      return { ...sim, prompt: { capability: id, reason: cap.reason ?? "" } };
    }
  }
}

/** Runs the actions of `event` on a node, in order. Does nothing while a permission dialog is open. */
export function dispatch(
  doc: Project,
  sim: Sim,
  nodeId: string,
  event = "onClick",
  item: ItemValues = {},
): Sim {
  if (sim.prompt) return sim;
  const node = findNode(doc, nodeId);
  if (!node) return sim;
  let next = sim;
  for (const a of node.events[event] ?? []) {
    // A permission dialog blocks the rest: the remaining actions run after it is answered.
    if (next.prompt) break;
    next = run(doc, next, a, `${node.name}.${event}`, item);
  }
  return next;
}

/** The system Back gesture: pops one screen; no-op at the first screen or behind a dialog. */
export function back(sim: Sim): Sim {
  if (sim.prompt || !canGoBack(sim)) return sim;
  return say({ ...sim, stack: sim.stack.slice(0, -1) }, "← back");
}

export function answerPrompt(sim: Sim, allow: boolean): Sim {
  if (!sim.prompt) return sim;
  const { capability } = sim.prompt;
  return say(
    {
      ...sim,
      prompt: null,
      permissions: { ...sim.permissions, [capability]: allow ? "granted" : "denied" },
    },
    `${capability} ${allow ? "granted" : "denied"}`,
  );
}

/** Switching tab restarts the back stack at that tab, as the generated app does. */
export function selectTab(doc: Project, sim: Sim, screenId: string): Sim {
  if (sim.prompt || !doc.screens.some((s) => s.id === screenId)) return sim;
  return { ...sim, stack: [{ screenId, args: {} }] };
}

/** Tabs show only in tab mode with at least two entries, while a tab screen is on top (same rule as codegen). */
export function tabBar(
  doc: Project,
  sim: Sim,
): { screenId: string; label: string; active: boolean }[] | null {
  const nav = doc.navigation;
  if (nav.type !== "tabs" || nav.tabs.length < 2) return null;
  const top = currentFrame(sim)?.screenId;
  if (!nav.tabs.some((t) => t.screenId === top)) return null;
  return nav.tabs.map((t) => ({
    screenId: t.screenId,
    label: t.label || doc.screens.find((s) => s.id === t.screenId)?.name || "",
    active: t.screenId === top,
  }));
}
