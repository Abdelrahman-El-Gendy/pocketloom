import {
  bindingSource,
  check,
  dataVars,
  formVars,
  isBinding,
  itemVars,
  RESERVED_NAMES,
  routeParams,
  routeVars,
  typesOf,
  VAR_NAME,
} from "@pocketloom/expression";
import {
  type Action,
  type Collection,
  capabilityInfo,
  collectionProblem,
  dataSourceProblem,
  enclosingForm,
  FORM_RESERVED_FIELD,
  fieldSettingsProblem,
  formNameProblem,
  formsOf,
  type PpmNode,
  type Project,
  routeShape,
  rowSets,
} from "@pocketloom/ppm";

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

type Scope = Parameters<typeof check>[1];
/**
 * Like `walk`, but tracks which variables are readable: inside the template (first child) of a
 * `List` with a known source, the row's fields are readable as `$item.<field>`.
 */
function walkScoped(
  n: PpmNode,
  scope: Scope,
  collections: readonly Collection[],
  f: (n: PpmNode, scope: Scope) => void,
) {
  f(n, scope);
  const source = n.type === "List" && typeof n.props.source === "string" ? n.props.source : "";
  const col = source ? collections.find((c) => c.name === source) : undefined;
  n.children.forEach((c, i) => {
    walkScoped(
      c,
      col && i === 0
        ? [
            ...scope.filter((v) => !v.name.startsWith("item.")),
            ...itemVars(col.fields, col.rows[0]),
          ]
        : scope,
      collections,
      f,
    );
  });
}
/** The actions of a list plus whatever its fetches run afterwards. */
const withFollowUps = (acts: readonly Action[]): Action[] =>
  acts.flatMap((a) =>
    a.type === "fetch" ? [a, ...(a.onSuccess ?? []), ...(a.onError ?? [])] : [a],
  );

function navTargets(n: PpmNode): string[] {
  const t: string[] = [];
  for (const as of Object.values(n.events))
    for (const a of withFollowUps(as)) if (a.type === "navigate") t.push(a.to);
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
  for (const s of doc.screens) {
    // Inside a screen, its route parameters are readable as $route.<name>.
    const scope = [
      ...doc.state,
      ...routeVars(s.route),
      ...doc.dataSources.flatMap((d) =>
        dataVars(d.name, { loading: false, error: false, count: 0 }),
      ),
      ...formScope(doc),
    ];
    walkScoped(s.root, scope, rowSets(doc), (n, scope) => {
      const at = { screenId: s.id, nodeId: n.id };
      for (const [key, val] of Object.entries(n.props)) {
        if (!isBinding(val)) continue;
        const src = bindingSource(val);
        scan(src);
        const r = check(src, scope);
        if (!r.ok)
          issues.push({
            rule: "binding-error",
            severity: "error",
            message: `${n.name}.${key}: ${r.message}`,
            ...at,
          });
      }
      for (const [ev, acts] of Object.entries(n.events))
        for (const a of withFollowUps(acts)) {
          if (a.type === "fetch") {
            if (!doc.dataSources.some((d) => d.name === a.source))
              issues.push({
                rule: "unknown-data-source",
                severity: "error",
                message: `${n.name}.${ev} fetches ${a.source || "(none)"}, which is not a data source`,
                ...at,
              });
            else if (a.form !== undefined && !formsOf(doc).some((f) => f.key === a.form))
              issues.push({
                rule: "unknown-form",
                severity: "error",
                message: `${n.name}.${ev} sends the fields of ${a.form || "(none)"}, which is not a form`,
                ...at,
              });
            else if (
              a.form !== undefined &&
              formsOf(doc).find((f) => f.key === a.form)?.screenId !== s.id
            )
              issues.push({
                rule: "form-other-screen",
                severity: "error",
                message: `${n.name}.${ev} sends the fields of ${a.form}, which is on another screen; the generated app can only read forms on the same screen`,
                ...at,
              });
            else if (
              a.form !== undefined &&
              doc.dataSources.find((d) => d.name === a.source)?.method !== "POST"
            )
              issues.push({
                rule: "form-body-needs-post",
                severity: "warning",
                message: `${n.name}.${ev} sends form ${a.form} but ${a.source} is not a POST source, so the body is ignored`,
                ...at,
              });
            else if (!a.onError?.length)
              issues.push({
                rule: "fetch-no-error-handling",
                severity: "warning",
                message: `${n.name}.${ev} fetches ${a.source} but does nothing when it fails`,
                ...at,
              });
            continue;
          }
          if (a.type === "navigate" && !screenIds.has(a.to))
            issues.push({
              rule: "unknown-screen",
              severity: "error",
              message: `${n.name}.${ev} navigates to a missing screen`,
              ...at,
            });
          if (a.type === "navigate") lintArgs(doc, a, `${n.name}.${ev}`, scope, at, issues);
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
          const r = check(a.value, scope);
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
  }
  // A variable read only by a guard is still used.
  for (const s of doc.screens) if (s.guard) scan(s.guard.when);
  for (const v of doc.state)
    if (!used.has(v.name) && !doc.screens.some((s) => setsVariable(s.root, v.name)))
      issues.push({
        rule: "unused-variable",
        severity: "warning",
        message: `Variable ${v.name} is never used`,
      });
}
/** A navigate action must give every :param of its target a value, and only those. */
function lintArgs(
  doc: Project,
  a: Extract<Action, { type: "navigate" }>,
  where: string,
  scope: Parameters<typeof check>[1],
  at: { screenId: string; nodeId: string },
  issues: Issue[],
) {
  const target = doc.screens.find((x) => x.id === a.to);
  if (!target) return;
  const params = routeParams(target.route);
  for (const p of params)
    if (!a.args?.[p]?.trim())
      issues.push({
        rule: "missing-route-param",
        severity: "warning",
        message: `${where} does not pass :${p} to ${target.route}`,
        ...at,
      });
  for (const [k, src] of Object.entries(a.args ?? {})) {
    if (!params.includes(k)) {
      issues.push({
        rule: "unknown-route-arg",
        severity: "warning",
        message: `${where} passes ${k}, which ${target.route} does not declare`,
        ...at,
      });
      continue;
    }
    const r = check(src, scope);
    if (!r.ok)
      issues.push({
        rule: "action-expression",
        severity: "error",
        message: `${where} arg ${k}: ${r.message}`,
        ...at,
      });
  }
}
function setsVariable(n: PpmNode, name: string): boolean {
  for (const acts of Object.values(n.events))
    if (acts.some((a) => a.type === "setState" && a.variable === name)) return true;
  return n.children.some((c) => setsVariable(c, name));
}

/** Every form's values as pseudo variables, so `$form.<key>.<field>` can be checked anywhere. */
const formScope = (doc: Project) =>
  formsOf(doc).flatMap((f) =>
    formVars(
      f.key,
      f.fields.map((x) => ({ name: x.name, value: "", error: "" })),
      false,
    ),
  );

/** Forms: unique keys and field names, sane validator settings, a checkable rule, and a submit button. */
function lintForms(doc: Project, issues: Issue[]) {
  const forms = formsOf(doc);
  const seen = new Set<string>();
  for (const s of doc.screens) {
    const ruleScope = [
      ...doc.state,
      ...formsOf({ screens: [s] }).flatMap((f) =>
        formVars(
          f.key,
          f.fields.map((x) => ({ name: x.name, value: "", error: "" })),
          false,
        ),
      ),
    ];
    walk(s.root, (n) => {
      const at = { screenId: s.id, nodeId: n.id };
      if (n.type === "Form") {
        const key = typeof n.props.key === "string" ? n.props.key : "";
        const problem = key ? formNameProblem(key) : "Give the form a name.";
        if (problem)
          issues.push({
            rule: "invalid-form-name",
            severity: "error",
            message: `${n.name}: ${problem}`,
            ...at,
          });
        else if (seen.has(key))
          issues.push({
            rule: "duplicate-form",
            severity: "error",
            message: `${n.name}: another form is already called ${key}`,
            ...at,
          });
        seen.add(key);
        let submit = false;
        walk(n, (c) => {
          if (c.type === "Button" && c.props.submit === true) submit = true;
        });
        if (!submit)
          issues.push({
            rule: "form-no-submit",
            severity: "warning",
            message: `${n.name} has no button that submits it`,
            ...at,
          });
        else if (!(n.events.onSubmit ?? []).length)
          issues.push({
            rule: "form-submit-does-nothing",
            severity: "warning",
            message: `${n.name} is submitted but runs no action`,
            ...at,
          });
      }
      if (n.type === "Button" && n.props.submit === true && !enclosingForm(doc, n.id))
        issues.push({
          rule: "submit-outside-form",
          severity: "error",
          message: `${n.name} submits a form but is not inside one`,
          ...at,
        });
      if (n.type !== "TextField") return;
      const field = typeof n.props.field === "string" ? n.props.field : "";
      const inForm = enclosingForm(doc, n.id);
      const hasValidators = [
        "required",
        "email",
        "minLength",
        "maxLength",
        "min",
        "max",
        "pattern",
        "rule",
      ].some((k) => n.props[k] !== undefined && n.props[k] !== "" && n.props[k] !== false);
      if ((field || hasValidators) && !inForm)
        issues.push({
          rule: "field-outside-form",
          severity: "warning",
          message: `${n.name} has a field name or validators but is not inside a form`,
          ...at,
        });
      if (!inForm) return;
      if (!field) {
        if (hasValidators)
          issues.push({
            rule: "field-no-name",
            severity: "warning",
            message: `${n.name} has validators but no field name, so they are ignored`,
            ...at,
          });
        return;
      }
      const name =
        formNameProblem(field) ??
        (field === FORM_RESERVED_FIELD ? `"${field}" is reserved.` : null);
      if (name) {
        issues.push({
          rule: "invalid-field-name",
          severity: "error",
          message: `${n.name}: ${name}`,
          ...at,
        });
        return;
      }
      const f = forms.find((x) => x.key === inForm);
      if (
        f &&
        f.fields.filter((x) => x.name === field).length > 1 &&
        f.fields.find((x) => x.name === field)?.nodeId !== n.id
      )
        issues.push({
          rule: "duplicate-field",
          severity: "error",
          message: `${n.name}: ${inForm} already has a field called ${field}`,
          ...at,
        });
      const clash = forms.find(
        (o) =>
          o.key !== inForm && o.fields.some((x) => `${o.key}_${x.name}` === `${inForm}_${field}`),
      );
      if (clash)
        issues.push({
          rule: "generated-name-clash",
          severity: "error",
          message: `${n.name}: ${inForm}.${field} and ${clash.key} produce the same generated name; rename one`,
          ...at,
        });
      const bad = fieldSettingsProblem(n.props);
      if (bad)
        issues.push({
          rule: "field-settings",
          severity: "error",
          message: `${n.name}: ${bad}`,
          ...at,
        });
      const rule = typeof n.props.rule === "string" ? n.props.rule.trim() : "";
      if (rule) {
        // A rule runs inside the screen's ViewModel: it can read variables and this screen's forms only.
        const r = check(rule, ruleScope);
        if (!r.ok)
          issues.push({
            rule: "field-rule",
            severity: "error",
            message: `${n.name} rule: ${r.message}`,
            ...at,
          });
        else if (r.type !== "boolean" && r.type !== "any")
          issues.push({
            rule: "field-rule",
            severity: "error",
            message: `${n.name} rule is a ${r.type}, not true or false`,
            ...at,
          });
      }
    });
  }
}

/** Mock data: valid collections, and every List pointing at one that exists, with a template to repeat. */
function lintCollections(doc: Project, issues: Issue[]) {
  for (const c of doc.collections) {
    const problem = collectionProblem(c, doc.collections);
    if (problem)
      issues.push({
        rule: "invalid-collection",
        severity: "error",
        message: `${c.name}: ${problem}`,
      });
  }
  for (const d of doc.dataSources) {
    const problem = dataSourceProblem(d, doc);
    if (problem)
      issues.push({
        rule: "invalid-data-source",
        severity: "error",
        message: `${d.name}: ${problem}`,
      });
    else if (!d.baseUrl)
      issues.push({
        rule: "data-source-no-url",
        severity: "warning",
        message: `${d.name} has no base URL, so the generated app cannot call it`,
      });
    else if (/^http:\/\//i.test(d.baseUrl))
      issues.push({
        rule: "data-source-cleartext",
        severity: "warning",
        message: `${d.name} uses http://: phones block plain HTTP by default. Use https://`,
      });
    if (d.fields.length === 0)
      issues.push({
        rule: "data-source-no-fields",
        severity: "warning",
        message: `${d.name} has no fields: paste a sample response on the Data tab`,
      });
  }
  for (const s of doc.screens)
    walk(s.root, (n) => {
      if (n.type !== "List" || typeof n.props.source !== "string" || !n.props.source) return;
      const at = { screenId: s.id, nodeId: n.id };
      if (
        !doc.collections.some((c) => c.name === n.props.source) &&
        !doc.dataSources.some((d) => d.name === n.props.source)
      ) {
        issues.push({
          rule: "unknown-collection",
          severity: "error",
          message: `${n.name} reads ${String(n.props.source)}, which is neither a collection nor a data source`,
          ...at,
        });
        return;
      }
      if (n.children.length === 0)
        issues.push({
          rule: "list-no-template",
          severity: "warning",
          message: `${n.name} has a source but nothing to repeat: add a component inside it`,
          ...at,
        });
      if (n.children.length > 1)
        issues.push({
          rule: "list-extra-children",
          severity: "warning",
          message: `${n.name} repeats only its first child; the others are ignored`,
          ...at,
        });
    });
}

/** Two screens that answer to the same link shape: the first one declared would always win. */
function lintLinks(doc: Project, issues: Issue[]) {
  if (!doc.navigation.links) return;
  const first = new Map<string, { name: string; route: string }>();
  for (const s of doc.screens) {
    const shape = routeShape(s.route);
    const other = first.get(shape);
    if (other === undefined) first.set(shape, { name: s.name, route: s.route });
    // An identical route is already reported as a duplicate route.
    else if (other.route !== s.route)
      issues.push({
        rule: "link-ambiguous",
        severity: "warning",
        message: `${s.name} and ${other.name} answer to the same link (${s.route} and ${other.route}); ${other.name} always wins`,
        screenId: s.id,
      });
  }
}

/** A guard needs a boolean condition over state, a real non-modal redirect with no params, and no loops. */
function lintGuards(doc: Project, issues: Issue[]) {
  const byId = new Map(doc.screens.map((s) => [s.id, s]));
  for (const s of doc.screens) {
    const g = s.guard;
    if (!g) continue;
    const at = { screenId: s.id };
    const r = check(g.when, doc.state);
    if (!r.ok)
      issues.push({
        rule: "guard-condition",
        severity: "error",
        message: `${s.name} guard: ${r.message}`,
        ...at,
      });
    else if (r.type !== "any" && r.type !== "boolean")
      issues.push({
        rule: "guard-not-boolean",
        severity: "error",
        message: `${s.name} guard must be true or false, not a ${r.type}`,
        ...at,
      });
    const to = byId.get(g.redirectTo);
    if (!to) {
      issues.push({
        rule: "guard-missing-redirect",
        severity: "error",
        message: `${s.name} guard redirects to a missing screen`,
        ...at,
      });
      continue;
    }
    if (routeParams(to.route).length)
      issues.push({
        rule: "guard-redirect-needs-params",
        severity: "error",
        message: `${s.name} guard redirects to ${to.route}, which needs route parameters a redirect can't give`,
        ...at,
      });
    if (to.presentation === "modal")
      issues.push({
        rule: "guard-redirect-modal",
        severity: "error",
        message: `${s.name} guard redirects to ${to.name}, which opens as a modal`,
        ...at,
      });
    // Follow the redirects: arriving back at this screen means the guards send people round in a circle.
    const seen = new Set<string>([s.id]);
    for (let c = byId.get(g.redirectTo); c?.guard; c = byId.get(c.guard.redirectTo)) {
      if (c.id === s.id) {
        issues.push({
          rule: "guard-loop",
          severity: "error",
          message: `${s.name} guard leads back to ${s.name}`,
          ...at,
        });
        break;
      }
      if (seen.has(c.id)) break;
      seen.add(c.id);
    }
  }
}

export function lint(doc: Project): Issue[] {
  const issues: Issue[] = [];
  lintState(doc, issues);
  lintGuards(doc, issues);
  lintLinks(doc, issues);
  lintCollections(doc, issues);
  lintForms(doc, issues);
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
  // Arriving at a guarded screen can end up at its redirect, so that screen is reachable through it.
  for (const s of doc.screens)
    if (s.guard && ids.has(s.guard.redirectTo)) {
      out.get(s.id)!.add(s.guard.redirectTo);
      exits.add(s.id);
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
  }
  for (const t of doc.navigation.tabs)
    if (!t.label || !t.icon)
      issues.push({
        rule: "tab-missing-label-or-icon",
        severity: "error",
        message: "Tab needs label and icon",
        screenId: t.screenId,
      });
  const screenById = new Map(doc.screens.map((s) => [s.id, s]));
  for (const t of doc.navigation.tabs) {
    const sc = screenById.get(t.screenId);
    if (!sc)
      issues.push({
        rule: "dangling-tab",
        severity: "error",
        message: "Tab points at a missing screen",
        screenId: t.screenId,
      });
    else if (routeParams(sc.route).length)
      issues.push({
        rule: "tab-needs-params",
        severity: "error",
        message: `${sc.name} is a tab but its route ${sc.route} needs parameters`,
        screenId: sc.id,
      });
  }
  if (doc.navigation.type === "tabs" && doc.navigation.tabs.length < 2)
    issues.push({
      rule: "tabs-too-few",
      severity: "warning",
      message: "Tab navigation needs at least two tabs; the app will use a plain stack",
    });
  if (doc.navigation.type === "drawer" && doc.navigation.tabs.length < 2)
    issues.push({
      rule: "drawer-too-few",
      severity: "warning",
      message: "Drawer navigation needs at least two destinations; the app will use a plain stack",
    });
  for (const s of doc.screens) {
    if (s.presentation !== "modal") continue;
    if (s.id === doc.navigation.startScreen)
      issues.push({
        rule: "modal-start-screen",
        severity: "error",
        message: `${s.name} is the start screen but opens as a modal`,
        screenId: s.id,
      });
    if (doc.navigation.tabs.some((t) => t.screenId === s.id))
      issues.push({
        rule: "modal-destination",
        severity: "error",
        message: `${s.name} is a tab or menu screen but opens as a modal`,
        screenId: s.id,
      });
  }
  const start = screenById.get(doc.navigation.startScreen);
  if (!start)
    issues.push({
      rule: "missing-start-screen",
      severity: "error",
      message: "The start screen does not exist",
    });
  else if (routeParams(start.route).length)
    issues.push({
      rule: "start-needs-params",
      severity: "error",
      message: `${start.name} is the start screen but its route needs parameters`,
      screenId: start.id,
    });
  const asked = new Set<string>();
  for (const s of doc.screens)
    walk(s.root, (n) => {
      for (const as of Object.values(n.events))
        for (const a of as) if (a.type === "requestPermission") asked.add(a.capability);
    });
  for (const c of doc.capabilities) {
    if (!c.enabled) continue;
    const info = capabilityInfo(c.id);
    if (info.reasonRequired && !c.reason?.trim())
      issues.push({
        rule: "missing-permission-reason",
        severity: "error",
        message: `${c.id} needs a reason string`,
      });
    if (info.askable && !asked.has(c.id))
      issues.push({
        rule: "capability-never-requested",
        severity: "warning",
        message: `${info.label} is on but no action ever asks for it`,
      });
  }
  return issues;
}
