import {
  check,
  dataVars,
  evaluate,
  formVars,
  initialEnv,
  parse,
  routeVars,
  type StateVar,
  zeroOf,
} from "@pocketloom/expression";
import {
  type Action,
  type Capability,
  enclosingForm,
  type FormInfo,
  formsOf,
  matchLink,
  type PpmNode,
  type Project,
  validateValue,
} from "@pocketloom/ppm";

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

/** The pretend phone around the app: network, GPS position and camera. Survives Restart. */
export interface Device {
  online: boolean;
  /** Where the fake GPS says the phone is; null = no fix. */
  location: { lat: number; lng: number } | null;
  /** `sample` hands the app a built-in test picture; `none` is a phone without a working camera. */
  camera: "sample" | "none";
}

/** A fixed, public landmark, so a fresh simulator never shows anyone's real position. */
export const DEFAULT_DEVICE: Device = {
  online: true,
  location: { lat: 37.7749, lng: -122.4194 },
  camera: "sample",
};

export type PermissionState = "granted" | "denied" | "notDetermined";

/** A running app: state values, the back stack, permission answers and a log of what the actions did. */
export interface Sim {
  vars: Record<string, Value>;
  stack: Frame[];
  permissions: Record<string, "granted" | "denied">;
  /** A permission dialog waiting for the user (the app is blocked until it is answered). */
  prompt: Prompt | null;
  /** The side menu is showing (drawer navigation only). */
  drawerOpen: boolean;
  device: Device;
  /** Editor test switch per data source: pretend its request is still running, failed, or returned nothing. */
  dataForce: Record<string, DataForce>;
  /** Form fields the person has typed in (`<form>.<field>`): only those show their error text. Values live in `vars` as `form.<form>.<field>`. */
  touched: Record<string, true>;
  log: string[];
}

export type DataForce = "loading" | "error" | "empty";
export type DataStatus = "loading" | "error" | "empty" | "ready";

/**
 * What a REST data source looks like right now. The editor never calls the network: a source answers
 * with its sample rows, fails while the pretend phone is offline, and can be forced into any state.
 */
export function dataState(
  doc: Project,
  sim: Sim,
  name: string,
): { status: DataStatus; rows: Record<string, string | number | boolean | null>[] } {
  const src = doc.dataSources.find((d) => d.name === name);
  if (!src) return { status: "error", rows: [] };
  const forced = sim.dataForce[name];
  if (forced === "loading") return { status: "loading", rows: [] };
  if (forced === "error" || !sim.device.online) return { status: "error", rows: [] };
  if (forced === "empty" || src.sample.length === 0) return { status: "empty", rows: [] };
  return { status: "ready", rows: src.sample };
}

/** Forces (or with null, releases) a data source's state for testing the screen around it. */
export function setDataForce(sim: Sim, name: string, force: DataForce | null): Sim {
  const dataForce = { ...sim.dataForce };
  if (force) dataForce[name] = force;
  else delete dataForce[name];
  return say({ ...sim, dataForce }, `${name}: ${force ? `forced ${force}` : "back to normal"}`);
}

const MAX_LOG = 50;
const say = (sim: Sim, line: string): Sim => ({ ...sim, log: [...sim.log, line].slice(-MAX_LOG) });

export function createSim(doc: Project, device: Device = DEFAULT_DEVICE): Sim {
  const start = doc.screens.find((s) => s.id === doc.navigation.startScreen) ?? doc.screens[0];
  const sim: Sim = {
    vars: initialEnv(doc.state),
    stack: [],
    permissions: {},
    prompt: null,
    drawerOpen: false,
    device: { ...device },
    dataForce: {},
    touched: {},
    log: [],
  };
  if (!start) return sim;
  const arrival = arrive(doc, sim, start.id, {});
  return { ...arrival.sim, stack: [arrival.frame] };
}

const MAX_REDIRECTS = 8;

/**
 * Follows guards from `screenId`: while a screen's condition is false, arrival moves to its redirect.
 * A condition that can't be evaluated lets people through (lint reports it), and a redirect chain longer
 * than the limit stops where it is.
 */
export function resolveGuards(
  doc: Project,
  sim: Sim,
  screenId: string,
): { screenId: string; hops: { from: string; to: string }[]; notes: string[] } {
  const vars: StateVar[] = doc.state.map((v) => ({
    ...v,
    initial: sim.vars[v.name] ?? zeroOf(v.type),
  }));
  const hops: { from: string; to: string }[] = [];
  const notes: string[] = [];
  let id = screenId;
  for (let i = 0; i < MAX_REDIRECTS; i++) {
    const s = doc.screens.find((x) => x.id === id);
    const g = s?.guard;
    if (!s || !g) break;
    const r = evalExpr(g.when, vars);
    if (!r.ok) {
      notes.push(`${s.name} guard: ${r.error}`);
      break;
    }
    if (r.type !== "boolean" && r.type !== "any") {
      notes.push(`${s.name} guard is a ${r.type}, not true or false`);
      break;
    }
    // `any`-typed values that aren't booleans let people through, like the generated app and the companion.
    if (typeof r.value !== "boolean" || r.value) break;
    if (!doc.screens.some((x) => x.id === g.redirectTo)) {
      notes.push(`${s.name} guard redirects to a missing screen`);
      break;
    }
    hops.push({ from: id, to: g.redirectTo });
    id = g.redirectTo;
    if (i === MAX_REDIRECTS - 1) notes.push("guards redirect in a circle; stopped");
  }
  return { screenId: id, hops, notes };
}

/** Arriving at a screen: runs its guards and logs any redirect. A redirect carries no route parameters. */
function arrive(
  doc: Project,
  sim: Sim,
  screenId: string,
  args: Record<string, string>,
): { sim: Sim; frame: Frame } {
  const r = resolveGuards(doc, sim, screenId);
  const name = (id: string) => doc.screens.find((s) => s.id === id)?.name ?? id;
  let next = sim;
  for (const h of r.hops) next = say(next, `guard: ${name(h.from)} → ${name(h.to)}`);
  for (const n of r.notes) next = say(next, n);
  return { sim: next, frame: { screenId: r.screenId, args: r.hops.length ? {} : args } };
}

export const currentFrame = (sim: Sim): Frame | undefined => sim.stack[sim.stack.length - 1];
export const canGoBack = (sim: Sim): boolean => sim.stack.length > 1;

/** The variables an expression on the current screen can read, with their live values. */
export function liveVars(
  doc: Project,
  sim: Sim,
  at: Frame | undefined = currentFrame(sim),
): StateVar[] {
  const frame = at;
  const screen = doc.screens.find((s) => s.id === frame?.screenId);
  const state: StateVar[] = doc.state.map((v) => ({
    ...v,
    initial: sim.vars[v.name] ?? zeroOf(v.type),
  }));
  const route = screen
    ? routeVars(screen.route).map((v) => ({ ...v, initial: frame?.args[v.name.slice(6)] ?? "" }))
    : [];
  const data = doc.dataSources.flatMap((d) => {
    const st = dataState(doc, sim, d.name);
    return dataVars(d.name, {
      loading: st.status === "loading",
      error: st.status === "error",
      count: st.rows.length,
    });
  });
  const form = formsOf(doc).flatMap((f) => {
    const st = formStatus(doc, sim, f.key, [...state, ...route, ...data]);
    return formVars(
      f.key,
      st.fields.map((x) => ({ name: x.name, value: x.value, error: x.shown ? x.error : "" })),
      st.valid,
    );
  });
  return [...state, ...route, ...data, ...form];
}

export interface FieldStatus {
  name: string;
  nodeId: string;
  value: string;
  /** What is wrong with the value right now, or "". */
  error: string;
  /** Whether the error is on screen: only after the person has typed in the field. */
  shown: boolean;
}

/**
 * Where a form stands: each field's typed text, its first failing validator (the built-in ones, then the
 * cross-field `rule`) and whether the whole form can be submitted. `base` is the non-form variables a rule may read.
 */
export function formStatus(
  doc: Project,
  sim: Sim,
  key: string,
  base?: readonly StateVar[],
): { fields: FieldStatus[]; valid: boolean } {
  const form = formsOf(doc).find((f) => f.key === key);
  if (!form) return { fields: [], valid: false };
  const textOf = (f: FormInfo["fields"][number]) => {
    const v = sim.vars[`form.${key}.${f.name}`];
    return typeof v === "string" ? v : String(f.props.value ?? "");
  };
  const baseVars =
    base ??
    (() => {
      const frame = currentFrame(sim);
      const screen = doc.screens.find((s) => s.id === frame?.screenId);
      return [
        ...doc.state.map((v) => ({ ...v, initial: sim.vars[v.name] ?? zeroOf(v.type) })),
        ...(screen
          ? routeVars(screen.route).map((v) => ({
              ...v,
              initial: frame?.args[v.name.slice(6)] ?? "",
            }))
          : []),
      ];
    })();
  // Rules read every form's typed text; error texts are blank and forms count as valid while a rule is checked.
  const raw = formsOf(doc).flatMap((f) =>
    formVars(
      f.key,
      f.fields.map((x) => ({
        name: x.name,
        value: sim.vars[`form.${f.key}.${x.name}`]?.toString() ?? String(x.props.value ?? ""),
        error: "",
      })),
      true,
    ),
  );
  const fields = form.fields.map((f): FieldStatus => {
    const value = textOf(f);
    let error = validateValue(f.props, value) ?? "";
    const rule = typeof f.props.rule === "string" ? f.props.rule.trim() : "";
    if (!error && rule) {
      const r = evalExpr(rule, [...baseVars, ...raw]);
      if (r.ok && r.value === false)
        error = String(f.props.ruleMessage || "").trim() || "Does not meet the rule";
    }
    return {
      name: f.name,
      nodeId: f.nodeId,
      value,
      error,
      shown: sim.touched[`${key}.${f.name}`] === true,
    };
  });
  return { fields, valid: fields.every((f) => f.error === "") };
}

const isSecret = (doc: Project, key: string, field: string): boolean =>
  formsOf(doc)
    .find((f) => f.key === key)
    ?.fields.find((f) => f.name === field)?.props.keyboard === "password";

/** Types into a form field: stores the text and marks the field touched, so its error can show. */
export function setField(doc: Project, sim: Sim, key: string, field: string, value: string): Sim {
  if (sim.prompt) return sim;
  const f = formsOf(doc)
    .find((x) => x.key === key)
    ?.fields.find((x) => x.name === field);
  if (!f) return sim;
  return say(
    {
      ...sim,
      vars: { ...sim.vars, [`form.${key}.${field}`]: value },
      touched: { ...sim.touched, [`${key}.${field}`]: true },
    },
    `${key}.${field} = ${isSecret(doc, key, field) ? "•••" : JSON.stringify(value)}`,
  );
}

/**
 * Submits a form. While any field is invalid nothing runs and every error is shown; otherwise the form's
 * `onSubmit` actions run in order.
 */
export function submitForm(doc: Project, sim: Sim, key: string): Sim {
  if (sim.prompt) return sim;
  const form = formsOf(doc).find((f) => f.key === key);
  if (!form) return sim;
  const st = formStatus(doc, sim, key);
  if (!st.valid) {
    const touched = { ...sim.touched };
    for (const f of form.fields) touched[`${key}.${f.name}`] = true;
    const bad = st.fields.filter((f) => f.error).length;
    return say(
      { ...sim, touched },
      `${key}: not submitted, ${bad} field${bad === 1 ? "" : "s"} invalid`,
    );
  }
  const node = findNode(doc, form.nodeId);
  let next = say(sim, `${key}: submitted`);
  for (const a of node?.events.onSubmit ?? []) {
    if (next.prompt) break;
    next = run(doc, next, a, `${node?.name ?? key}.onSubmit`);
  }
  return next;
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
      sim = say(sim, `→ ${target.route}${shown}`);
      const arrival = arrive(doc, sim, target.id, args);
      return { ...arrival.sim, stack: [...arrival.sim.stack, arrival.frame] };
    }
    case "goBack":
      return canGoBack(sim)
        ? say({ ...sim, stack: sim.stack.slice(0, -1) }, "← back")
        : say(sim, "← back (already at the first screen)");
    case "fetch": {
      const src = doc.dataSources.find((d) => d.name === a.source);
      if (!src) return say(sim, `${where}: fetch of unknown data source ${a.source || "(none)"}`);
      const st = dataState(doc, sim, src.name);
      let body = "";
      if (a.form) {
        const fs = formStatus(doc, sim, a.form);
        if (!fs.fields.length) return say(sim, `${where}: fetch sends unknown form ${a.form}`);
        const obj = Object.fromEntries(
          fs.fields.map((f) => [f.name, isSecret(doc, a.form as string, f.name) ? "•••" : f.value]),
        );
        body = ` body ${JSON.stringify(obj)}`;
      }
      let next = say(
        sim,
        `fetch ${src.method} ${src.baseUrl}${src.path}${body}: ${st.status === "ready" ? `${st.rows.length} rows` : st.status}`,
      );
      // A request that never finishes runs neither follow-up.
      if (st.status === "loading") return next;
      for (const f of st.status === "error" ? (a.onError ?? []) : (a.onSuccess ?? []))
        next = run(doc, next, f, `${where} fetch`, item);
      return next;
    }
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
  if (node.type === "Button" && node.props.submit === true && event === "onClick") {
    const key = enclosingForm(doc, nodeId);
    if (key) return submitForm(doc, sim, key);
  }
  let next = sim;
  for (const a of node.events[event] ?? []) {
    // A permission dialog blocks the rest: the remaining actions run after it is answered.
    if (next.prompt) break;
    next = run(doc, next, a, `${node.name}.${event}`, item);
  }
  return next;
}

/** The system Back gesture: closes the side menu if it is open, else pops one screen; no-op at the first screen or behind a dialog. */
export function back(sim: Sim): Sim {
  if (sim.prompt) return sim;
  if (sim.drawerOpen) return say({ ...sim, drawerOpen: false }, "drawer: closed");
  if (!canGoBack(sim)) return sim;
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
  const arrival = arrive(doc, sim, screenId, {});
  return { ...arrival.sim, drawerOpen: false, stack: [arrival.frame] };
}

/**
 * Opens a deep link as the OS would hand it to a running app. A link that matches nothing is logged and ignored.
 * A tab or menu destination is selected (restarting its back stack); any other screen is pushed over the start
 * screen so Back goes home. Guards run first, so a guarded target lands on its redirect.
 */
export function openLink(doc: Project, sim: Sim, url: string): Sim {
  if (sim.prompt) return sim;
  const m = matchLink(doc, url);
  if (!m) return say(sim, `link ignored: ${url}`);
  const shown = Object.keys(m.args).length ? ` ${JSON.stringify(m.args)}` : "";
  const target = doc.screens.find((s) => s.id === m.screenId);
  let next = say(
    { ...sim, drawerOpen: false },
    `link: ${url} → ${target?.route ?? m.screenId}${shown}`,
  );
  const arrival = arrive(doc, next, m.screenId, m.args);
  next = arrival.sim;
  const nav = doc.navigation;
  const isDestination =
    nav.type !== "stack" && nav.tabs.some((t) => t.screenId === arrival.frame.screenId);
  if (isDestination || arrival.frame.screenId === nav.startScreen)
    return { ...next, stack: [arrival.frame] };
  const start = arrive(doc, next, nav.startScreen, {});
  // A start screen whose guard sends people to the target's own screen would stack it twice.
  if (start.frame.screenId === arrival.frame.screenId)
    return { ...start.sim, stack: [arrival.frame] };
  return { ...start.sim, stack: [start.frame, arrival.frame] };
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

/**
 * What is on screen: the top screen, or, when it is a modal, the screen beneath it with the modal as a
 * sheet over it. `base` is always a full-window screen frame.
 */
export function layers(doc: Project, sim: Sim): { base: Frame | undefined; modal: Frame | null } {
  const top = currentFrame(sim);
  const isModal = (f: Frame | undefined) =>
    doc.screens.find((s) => s.id === f?.screenId)?.presentation === "modal";
  if (top && isModal(top) && sim.stack.length > 1) {
    return { base: sim.stack[sim.stack.length - 2], modal: top };
  }
  return { base: top, modal: null };
}

/** The side menu, in drawer mode with at least two destinations, while one of them is on top. */
export function drawerMenu(
  doc: Project,
  sim: Sim,
): { items: { screenId: string; label: string; active: boolean }[]; open: boolean } | null {
  const nav = doc.navigation;
  if (nav.type !== "drawer" || nav.tabs.length < 2) return null;
  const top = currentFrame(sim)?.screenId;
  if (!nav.tabs.some((t) => t.screenId === top)) return null;
  return {
    open: sim.drawerOpen,
    items: nav.tabs.map((t) => ({
      screenId: t.screenId,
      label: t.label || doc.screens.find((s) => s.id === t.screenId)?.name || "",
      active: t.screenId === top,
    })),
  };
}

/** Opens or closes the side menu. Ignored behind a permission dialog or when there is no drawer. */
export function setDrawer(doc: Project, sim: Sim, open: boolean): Sim {
  if (sim.prompt || sim.drawerOpen === open || !drawerMenu(doc, sim)) return sim;
  return say({ ...sim, drawerOpen: open }, open ? "drawer: open" : "drawer: closed");
}

/** Goes online or offline. The app keeps running; its log records the change. */
export function setOnline(sim: Sim, online: boolean): Sim {
  if (sim.device.online === online) return sim;
  return say(
    { ...sim, device: { ...sim.device, online } },
    online ? "network: online" : "network: offline",
  );
}

const validLat = (n: number) => Number.isFinite(n) && n >= -90 && n <= 90;
const validLng = (n: number) => Number.isFinite(n) && n >= -180 && n <= 180;

/** Moves the fake GPS. Out-of-range coordinates are ignored; null drops the fix. */
export function setLocation(sim: Sim, location: Device["location"]): Sim {
  if (location && !(validLat(location.lat) && validLng(location.lng))) return sim;
  const where = location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : "no fix";
  return say({ ...sim, device: { ...sim.device, location } }, `location: ${where}`);
}

export function setCamera(sim: Sim, camera: Device["camera"]): Sim {
  if (sim.device.camera === camera) return sim;
  return say(
    { ...sim, device: { ...sim.device, camera } },
    `camera: ${camera === "none" ? "unavailable" : "sample image"}`,
  );
}

/**
 * Forces a capability's permission, to test every branch: granted and denied are remembered, and
 * notDetermined forgets the answer so the next request asks again. Closes a pending dialog for it.
 */
export function setPermission(sim: Sim, capability: Capability["id"], state: PermissionState): Sim {
  const permissions = { ...sim.permissions };
  if (state === "notDetermined") delete permissions[capability];
  else permissions[capability] = state;
  const prompt = sim.prompt?.capability === capability ? null : sim.prompt;
  return say({ ...sim, permissions, prompt }, `${capability} set to ${state}`);
}
