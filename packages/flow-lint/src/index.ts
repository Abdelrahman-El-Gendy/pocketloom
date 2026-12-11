import {
  bindingSource,
  check,
  isBinding,
  RESERVED_NAMES,
  typesOf,
  VAR_NAME,
} from "@pocketloom/expression";
import type { Action, PpmNode, Project } from "@pocketloom/ppm";

export type Issue = {
  rule: string;
  severity: "error" | "warning";
  message: string;
  screenId?: string;
  nodeId?: string;
  edgeId?: string;
};

function walk(n: PpmNode, f: (n: PpmNode) => void) {
  f(n);
  for (const c of n.children) walk(c, f);
}
function navTargets(n: PpmNode): string[] {
  const t: string[] = [];
  const add = (a: Action) => {
    if (a.type === "navigate") t.push(a.to);
  };
  for (const as of Object.values(n.events)) for (const a of as) add(a);
  return t;
}

const STATE_REF = /\$state\.([A-Za-z_][A-Za-z0-9_]*)/g;

/** State, binding and action checks: every expression must parse, type-check and only use declared variables. */
function lintState(doc: Project, issues: Issue[]) {
  const types = typesOf(doc.state);
  const used = new Set<string>();
  const screenIds = new Set(doc.screens.map((s) => s.id));
  const scan = (src: string) => {
    for (const m of src.matchAll(STATE_REF)) used.add(m[1]!);
  };
  const seen = new Set<string>();
  for (const v of doc.state) {
    if (!VAR_NAME.test(v.name) || RESERVED_NAMES.has(v.name))
      issues.push({
        rule: "invalid-variable-name",
        severity: "error",
        message: `"${v.name}" is not a valid variable name`,
      });
    if (seen.has(v.name))
      issues.push({
        rule: "duplicate-variable",
        severity: "error",
        message: `Variable ${v.name} is declared twice`,
      });
    seen.add(v.name);
    if (v.initial !== null && typeof v.initial !== v.type)
      issues.push({
        rule: "bad-initial-value",
        severity: "error",
        message: `${v.name} should start as a ${v.type}`,
      });
  }
  for (const s of doc.screens)
    walk(s.root, (n) => {
      const at = { screenId: s.id, nodeId: n.id };
      for (const [key, val] of Object.entries(n.props)) {
        if (!isBinding(val)) continue;
        const src = bindingSource(val);
        scan(src);
        const r = check(src, doc.state);
        if (!r.ok)
          issues.push({
            rule: "binding-error",
            severity: "error",
            message: `${n.name}.${key}: ${r.message}`,
            ...at,
          });
      }
      for (const [ev, acts] of Object.entries(n.events))
        for (const a of acts) {
          if (a.type === "navigate" && !screenIds.has(a.to))
            issues.push({
              rule: "unknown-screen",
              severity: "error",
              message: `${n.name}.${ev} navigates to a missing screen`,
              ...at,
            });
          if (a.type !== "setState") continue;
          scan(a.value);
          const want = types[a.variable];
          if (!want) {
            issues.push({
              rule: "unknown-variable",
              severity: "error",
              message: `${n.name}.${ev} sets unknown variable ${a.variable || "(none)"}`,
              ...at,
            });
            continue;
          }
          const r = check(a.value, doc.state);
          if (!r.ok)
            issues.push({
              rule: "action-expression",
              severity: "error",
              message: `${n.name}.${ev}: ${r.message}`,
              ...at,
            });
          else if (r.type !== "any" && r.type !== want)
            issues.push({
              rule: "action-type-mismatch",
              severity: "error",
              message: `${n.name}.${ev}: ${a.variable} is a ${want} but the value is a ${r.type}`,
              ...at,
            });
        }
    });
  for (const v of doc.state)
    if (!used.has(v.name) && !doc.screens.some((s) => setsVariable(s.root, v.name)))
      issues.push({
        rule: "unused-variable",
        severity: "warning",
        message: `Variable ${v.name} is never used`,
      });
}
function setsVariable(n: PpmNode, name: string): boolean {
  for (const acts of Object.values(n.events))
    if (acts.some((a) => a.type === "setState" && a.variable === name)) return true;
  return n.children.some((c) => setsVariable(c, name));
}

export function lint(doc: Project): Issue[] {
  const issues: Issue[] = [];
  lintState(doc, issues);
  const ids = new Set(doc.screens.map((s) => s.id));
  const out = new Map<string, Set<string>>();
  const exits = new Set<string>(); // screens that can leave (navigate or goBack)
  for (const s of doc.screens) out.set(s.id, new Set());
  for (const e of doc.navigation.edges) {
    if (!ids.has(e.from) || !ids.has(e.to))
      issues.push({
        rule: "dangling-edge",
        severity: "error",
        message: "Edge references a missing screen",
        edgeId: e.id,
      });
    else {
      out.get(e.from)!.add(e.to);
      exits.add(e.from);
    }
  }
  for (const s of doc.screens)
    walk(s.root, (n) => {
      for (const to of navTargets(n)) {
        out.get(s.id)!.add(to);
        exits.add(s.id);
      }
      for (const as of Object.values(n.events))
        if (as.some((a) => a.type === "goBack")) exits.add(s.id);
      for (const as of Object.values(n.events))
        for (const a of as)
          if (
            a.type === "requestPermission" &&
            !doc.capabilities.find((c) => c.id === a.capability && c.enabled)
          )
            issues.push({
              rule: "missing-capability",
              severity: "error",
              message: `Capability ${a.capability} not enabled`,
              screenId: s.id,
              nodeId: n.id,
            });
    });
  const tabIds = new Set(doc.navigation.tabs.map((t) => t.screenId));
  const seen = new Set<string>();
  const stack = [doc.navigation.startScreen, ...tabIds];
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    for (const x of out.get(c) ?? []) stack.push(x);
  }
  const routes = new Map<string, string>();
  for (const s of doc.screens) {
    if (!seen.has(s.id))
      issues.push({
        rule: "unreachable-screen",
        severity: "warning",
        message: `${s.name} is unreachable`,
        screenId: s.id,
      });
    if (
      !exits.has(s.id) &&
      doc.screens.length > 1 &&
      !tabIds.has(s.id) &&
      s.id !== doc.navigation.startScreen
    )
      issues.push({
        rule: "dead-end",
        severity: "warning",
        message: `${s.name} has no way out`,
        screenId: s.id,
      });
    if (routes.has(s.route))
      issues.push({
        rule: "duplicate-route",
        severity: "error",
        message: `Route ${s.route} used twice`,
        screenId: s.id,
      });
    routes.set(s.route, s.id);
    for (const m of s.route.matchAll(/:(\w+)/g)) {
      const p = m[1]!;
      const provided = doc.navigation.edges.some((e) => e.to === s.id && e.trigger?.includes(p));
      if (!provided)
        issues.push({
          rule: "missing-route-param",
          severity: "warning",
          message: `Route param :${p} has no provider`,
          screenId: s.id,
        });
    }
  }
  for (const t of doc.navigation.tabs)
    if (!t.label || !t.icon)
      issues.push({
        rule: "tab-missing-label-or-icon",
        severity: "error",
        message: "Tab needs label and icon",
        screenId: t.screenId,
      });
  for (const c of doc.capabilities)
    if (c.enabled && !c.reason && ["camera", "location", "notifications"].includes(c.id))
      issues.push({
        rule: "missing-permission-reason",
        severity: "error",
        message: `${c.id} needs a reason string`,
      });
  return issues;
}
