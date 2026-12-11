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

export function lint(doc: Project): Issue[] {
  const issues: Issue[] = [];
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
