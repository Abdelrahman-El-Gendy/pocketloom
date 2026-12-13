import {
  fitly,
  fitlyDrawer,
  fitlyFlow,
  fitlyForm,
  fitlyGuard,
  fitlyLinks,
  fitlyModal,
  fitlyRest,
} from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { lint } from "./index";

const rules = (d = fitly) => lint(d).map((i) => i.rule);
describe("flow-lint", () => {
  it("fixture has no errors", () =>
    expect(lint(fitly).filter((i) => i.severity === "error")).toEqual([]));
  it("flags unreachable screens (stats, profile, settings)", () =>
    expect(rules().filter((r) => r === "unreachable-screen")).toHaveLength(3));
  it("duplicate route", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.route = "/home";
    expect(rules(d)).toContain("duplicate-route");
  });
  it("dead end", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.root.children = [];
    expect(rules(d)).toContain("dead-end");
  });
  it("route param without provider", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.route = "/w/:id";
    expect(rules(d)).toContain("missing-route-param");
  });
  it("tab without icon", () => {
    const d = structuredClone(fitly);
    d.navigation.tabs = [{ screenId: "scr_stats" }];
    expect(rules(d)).toContain("tab-missing-label-or-icon");
  });
  it("missing permission reason", () => {
    const d = structuredClone(fitly);
    d.capabilities = [{ id: "camera", enabled: true }];
    expect(rules(d)).toContain("missing-permission-reason");
  });
  it("permission action needs capability", () => {
    const d = structuredClone(fitly);
    d.screens[0]!.root.children[1]!.events.onClick = [
      { type: "requestPermission", capability: "camera" },
    ];
    expect(rules(d)).toContain("missing-capability");
  });
});

describe("state, bindings and actions", () => {
  const withState = () => {
    const d = structuredClone(fitly);
    d.state = [
      { name: "count", type: "number", initial: 0 },
      { name: "name", type: "string", initial: "Ana" },
    ];
    return d;
  };
  const greeting = (d: typeof fitly) =>
    d.screens[0]!.root.children.find((c) => c.id === "nd_home_t")!;
  const button = (d: typeof fitly) =>
    d.screens[0]!.root.children.find((c) => c.id === "nd_home_b")!;
  const ruleSet = (d: typeof fitly) => new Set(lint(d).map((i) => i.rule));

  it("a valid binding and action produce no errors", () => {
    const d = withState();
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
    greeting(d).props.text = "=`Hi ${$state.name}, ${$state.count}`";
    button(d).events.onClick = [{ type: "setState", variable: "count", value: "$state.count + 1" }];
    expect(lint(d).filter((i) => i.severity === "error")).toEqual([]);
    expect(lint(d).some((i) => i.rule === "unused-variable")).toBe(false);
  });
  it("flags binding syntax and unknown-variable errors on the node", () => {
    const d = withState();
    greeting(d).props.text = "=$state.nope";
    const issue = lint(d).find((i) => i.rule === "binding-error")!;
    expect(issue.nodeId).toBe("nd_home_t");
    expect(issue.message).toMatch(/Unknown state/);
    greeting(d).props.text = "=1 +";
    expect(ruleSet(d).has("binding-error")).toBe(true);
  });
  it("flags setState on an unknown variable, bad expressions and type mismatches", () => {
    const d = withState();
    button(d).events.onClick = [{ type: "setState", variable: "ghost", value: "1" }];
    expect(ruleSet(d).has("unknown-variable")).toBe(true);
    button(d).events.onClick = [{ type: "setState", variable: "count", value: "1 +" }];
    expect(ruleSet(d).has("action-expression")).toBe(true);
    button(d).events.onClick = [{ type: "setState", variable: "count", value: "'text'" }];
    expect(ruleSet(d).has("action-type-mismatch")).toBe(true);
  });
  it("flags navigate to a missing screen", () => {
    const d = withState();
    button(d).events.onClick = [{ type: "navigate", to: "scr_missing" }];
    expect(ruleSet(d).has("unknown-screen")).toBe(true);
  });
  it("flags invalid, reserved, duplicate names, bad initials and unused variables", () => {
    const d = structuredClone(fitly);
    d.state = [
      { name: "class", type: "string", initial: "" },
      { name: "a", type: "number", initial: 1 },
      { name: "a", type: "number", initial: "x" },
    ];
    const r = ruleSet(d);
    for (const x of [
      "invalid-variable-name",
      "duplicate-variable",
      "bad-initial-value",
      "unused-variable",
    ])
      expect(r.has(x), x).toBe(true);
  });
  it("literal text that starts with == is not a binding", () => {
    const d = withState();
    greeting(d).props.text = "==not an expression";
    expect(ruleSet(d).has("binding-error")).toBe(false);
  });
});

describe("flow-lint: tabs and route params", () => {
  const nav = (d: typeof fitlyFlow) =>
    d.screens[0]!.root.children.find((n) => n.id === "nd_home_b")!.events.onClick!.find(
      (a) => a.type === "navigate",
    )!;
  it("the flow fixture is clean of errors and warnings about params and tabs", () => {
    const bad = lint(fitlyFlow).filter(
      (i) => ["error"].includes(i.severity) || /param|tab|arg/.test(i.rule),
    );
    expect(bad).toEqual([]);
  });
  it("$route.<name> is only valid in a screen whose route declares it", () => {
    const d = structuredClone(fitlyFlow);
    d.screens.find((s) => s.id === "scr_detail")!.route = "/workout/detail";
    expect(rules(d)).toContain("binding-error");
  });
  it("navigate must pass each param, and only declared ones", () => {
    const d = structuredClone(fitlyFlow);
    const a = nav(d);
    if (a.type !== "navigate") throw new Error("fixture");
    a.args = {};
    expect(rules(d)).toContain("missing-route-param");
    a.args = { id: "`1`", extra: "`2`" };
    expect(rules(d)).toContain("unknown-route-arg");
    a.args = { id: "$state.nope" };
    expect(rules(d)).toContain("action-expression");
  });
  it("tabs and the start screen cannot need parameters; tabs need two entries", () => {
    const d = structuredClone(fitlyFlow);
    d.navigation.tabs.push({ screenId: "scr_detail", label: "D", icon: "d" });
    expect(rules(d)).toContain("tab-needs-params");
    const e = structuredClone(fitlyFlow);
    e.navigation.startScreen = "scr_detail";
    expect(rules(e)).toContain("start-needs-params");
    const f = structuredClone(fitlyFlow);
    f.navigation.tabs = f.navigation.tabs.slice(0, 1);
    expect(rules(f)).toContain("tabs-too-few");
    f.navigation.tabs = [{ screenId: "gone", label: "x", icon: "x" }];
    expect(rules(f)).toContain("dangling-tab");
  });
});

describe("flow-lint: capabilities", () => {
  const on = (id: "camera" | "push" | "biometrics", reason?: string) => {
    const d = structuredClone(fitly);
    d.capabilities = [{ id, enabled: true, ...(reason ? { reason } : {}) }];
    return d;
  };
  it("camera needs a reason; push and biometrics do not", () => {
    expect(rules(on("camera"))).toContain("missing-permission-reason");
    expect(rules(on("camera", "Scan meals"))).not.toContain("missing-permission-reason");
    expect(rules(on("push"))).not.toContain("missing-permission-reason");
    expect(rules(on("biometrics"))).not.toContain("missing-permission-reason");
  });
  it("warns when an askable capability is never requested, not for biometrics", () => {
    expect(rules(on("camera", "x"))).toContain("capability-never-requested");
    expect(rules(on("biometrics"))).not.toContain("capability-never-requested");
    const d = on("camera", "x");
    d.screens[0]!.root.children.find((n) => n.id === "nd_home_b")!.events.onClick!.push({
      type: "requestPermission",
      capability: "camera",
    });
    expect(rules(d)).not.toContain("capability-never-requested");
  });
});

describe("mock data", () => {
  const withList = (source: string, tpl?: object) => {
    const d = structuredClone(fitly);
    d.collections = [
      {
        id: "col_1",
        name: "workouts",
        fields: [
          { name: "title", type: "string" },
          { name: "reps", type: "number" },
        ],
        rows: [{ title: "Squat", reps: 5 }],
      },
    ];
    d.screens[0]!.root.children.push({
      id: "nd_l",
      type: "List",
      name: "Workouts",
      props: { gap: 8, source },
      events: {},
      children: tpl
        ? [
            {
              id: "nd_t",
              type: "Text",
              name: "Row",
              props: {},
              events: {},
              children: [],
              ...tpl,
            } as never,
          ]
        : [],
    });
    return d;
  };
  const row = (text: string) => ({ props: { text } });

  it("item fields are readable inside the list template", () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax
    const d = withList("workouts", row("=`${$item.title} x${$item.reps}`"));
    expect(lint(d).filter((i) => i.severity === "error")).toEqual([]);
  });
  it("item fields are an error outside a list, and unknown fields are caught inside", () => {
    const outside = structuredClone(fitly);
    outside.screens[0]!.root.children[0]!.props.title = "=$item.title";
    expect(rules(outside)).toContain("binding-error");
    const d = withList("workouts", row("=$item.missing"));
    expect(rules(d)).toContain("binding-error");
  });
  it("a number field binds on its own without a type error", () => {
    const d = withList("workouts", row("=$item.reps"));
    expect(lint(d).filter((i) => i.rule === "binding-error")).toEqual([]);
  });
  it("flags an unknown source, a missing template and extra children", () => {
    expect(rules(withList("nope", row("x")))).toContain("unknown-collection");
    expect(rules(withList("workouts"))).toContain("list-no-template");
    const d = withList("workouts", row("x"));
    d.screens[0]!.root.children.at(-1)!.children.push({
      id: "nd_t2",
      type: "Text",
      name: "Second",
      props: {},
      events: {},
      children: [],
    });
    expect(rules(d)).toContain("list-extra-children");
  });
  it("a list without a source is untouched", () => {
    expect(rules(withList(""))).not.toContain("unknown-collection");
    expect(rules(withList(""))).not.toContain("list-no-template");
  });
  it("reports an invalid collection", () => {
    const d = withList("workouts", row("x"));
    d.collections[0]!.fields.push({ name: "title", type: "string" });
    expect(rules(d)).toContain("invalid-collection");
  });
});

describe("drawer navigation", () => {
  it("the drawer fixture has no errors", () =>
    expect(lint(fitlyDrawer).filter((i) => i.severity === "error")).toEqual([]));
  it("warns when there are fewer than two destinations", () => {
    const d = structuredClone(fitlyDrawer);
    d.navigation.tabs = d.navigation.tabs.slice(0, 1);
    expect(rules(d)).toContain("drawer-too-few");
    expect(rules(d)).not.toContain("tabs-too-few");
  });
  it("drawer destinations count as reachable, exactly like tabs", () => {
    const unreachable = (d: typeof fitlyFlow) =>
      lint(d)
        .filter((i) => i.rule === "unreachable-screen")
        .map((i) => i.message);
    expect(unreachable(fitlyDrawer)).toEqual(["Settings is unreachable"]);
    expect(unreachable(fitlyDrawer)).toEqual(unreachable(fitlyFlow));
  });
});

describe("modal screens", () => {
  it("the modal fixture has no errors", () =>
    expect(lint(fitlyModal).filter((i) => i.severity === "error")).toEqual([]));
  it("flags a modal start screen and a modal tab", () => {
    const d = structuredClone(fitlyModal);
    d.screens.find((s) => s.id === d.navigation.startScreen)!.presentation = "modal";
    d.screens.find((s) => s.id === "scr_stats")!.presentation = "modal";
    expect(rules(d)).toContain("modal-start-screen");
    expect(rules(d)).toContain("modal-destination");
  });
  it("a modal reached by a button is reachable", () => {
    const unreachable = lint(fitlyModal)
      .filter((i) => i.rule === "unreachable-screen")
      .map((i) => i.message);
    expect(unreachable).not.toContain("Filters is unreachable");
  });
});

describe("guards", () => {
  const issues = (mut: (d: typeof fitlyGuard) => void) => {
    const d = structuredClone(fitlyGuard);
    mut(d);
    return lint(d);
  };
  const profile = (d: typeof fitlyGuard) => d.screens.find((s) => s.id === "scr_profile")!;
  it("the guard fixture has no errors and no false unreachable warnings", () => {
    expect(lint(fitlyGuard).filter((i) => i.severity === "error")).toEqual([]);
    const unreachable = lint(fitlyGuard)
      .filter((i) => i.rule === "unreachable-screen")
      .map((i) => i.message);
    expect(unreachable).not.toContain("Sign in is unreachable");
  });
  it("a variable read only by a guard is not unused", () => {
    const d = structuredClone(fitlyGuard);
    d.state.push({ name: "vip", type: "boolean", initial: false });
    profile(d).guard = { when: "$state.vip", redirectTo: "scr_signin" };
    expect(lint(d).filter((i) => i.rule === "unused-variable" && /vip/.test(i.message))).toEqual(
      [],
    );
  });
  it("flags a bad or non-boolean condition", () => {
    expect(issues((d) => (profile(d).guard!.when = "$state.nope")).map((i) => i.rule)).toContain(
      "guard-condition",
    );
    expect(issues((d) => (profile(d).guard!.when = "1 + 1")).map((i) => i.rule)).toContain(
      "guard-not-boolean",
    );
  });
  it("flags a missing, parameterised or modal redirect", () => {
    expect(issues((d) => (profile(d).guard!.redirectTo = "nope")).map((i) => i.rule)).toContain(
      "guard-missing-redirect",
    );
    expect(
      issues((d) => (profile(d).guard!.redirectTo = "scr_detail")).map((i) => i.rule),
    ).toContain("guard-redirect-needs-params");
    expect(
      issues((d) => {
        d.screens.find((s) => s.id === "scr_signin")!.presentation = "modal";
      }).map((i) => i.rule),
    ).toContain("guard-redirect-modal");
  });
  it("flags guards that redirect round in a circle", () => {
    const l = issues((d) => {
      d.screens.find((s) => s.id === "scr_signin")!.guard = {
        when: "$state.signedIn",
        redirectTo: "scr_profile",
      };
    });
    expect(l.filter((i) => i.rule === "guard-loop").length).toBe(2);
  });
});

describe("deep links", () => {
  it("the links fixture has no errors and no link warnings", () => {
    expect(lint(fitlyLinks).filter((i) => i.severity === "error")).toEqual([]);
    expect(lint(fitlyLinks).filter((i) => i.rule === "link-ambiguous")).toEqual([]);
  });
  it("warns when two routes answer to the same link shape", () => {
    const d = structuredClone(fitlyLinks);
    d.screens.push({
      ...structuredClone(d.screens[0]!),
      id: "scr_dup",
      name: "Dup",
      route: "/workout/:workoutId",
    });
    const w = lint(d).filter((i) => i.rule === "link-ambiguous");
    expect(w).toHaveLength(1);
    expect(w[0]?.screenId).toBe("scr_dup");
  });
  it("says nothing while links are off", () => {
    const d = structuredClone(fitlyGuard);
    d.screens.push({
      ...structuredClone(d.screens[0]!),
      id: "scr_dup",
      name: "Dup",
      route: "/workout/:workoutId",
    });
    expect(lint(d).some((i) => i.rule === "link-ambiguous")).toBe(false);
  });
});

describe("REST data sources", () => {
  it("the fixture has no errors", () =>
    expect(lint(fitlyRest).filter((i) => i.severity === "error")).toEqual([]));
  it("flags a fetch of an unknown source and a list reading nothing real", () => {
    const d = structuredClone(fitlyRest);
    d.dataSources = [];
    const r = rules(d);
    expect(r).toContain("unknown-data-source");
    expect(r).toContain("unknown-collection");
  });
  it("warns about a fetch with no error handling", () => {
    const d = structuredClone(fitlyRest);
    const btn = d.screens
      .find((s) => s.id === "scr_stats")!
      .root.children.find((c) => c.id === "nd_stats_reload")!;
    delete (btn.events.onClick![0] as { onError?: unknown }).onError;
    expect(rules(d)).toContain("fetch-no-error-handling");
  });
  it("checks $data expressions and the actions after a fetch", () => {
    const d = structuredClone(fitlyRest);
    const stats = d.screens.find((s) => s.id === "scr_stats")!.root.children;
    stats.find((c) => c.id === "nd_stats_count")!.props.text = "=`${$data.nope.count}`";
    const f = stats.find((c) => c.id === "nd_stats_reload")!.events.onClick![0] as {
      onSuccess: unknown[];
    };
    f.onSuccess = [{ type: "navigate", to: "scr_missing" }];
    const r = rules(d);
    expect(r).toContain("binding-error");
    expect(r).toContain("unknown-screen");
  });
  it("warns about plain http, a missing URL and missing fields", () => {
    const d = structuredClone(fitlyRest);
    d.dataSources[0]!.baseUrl = "http://example.com";
    d.dataSources[0]!.fields = [];
    d.dataSources[0]!.sample = [];
    expect(rules(d)).toEqual(
      expect.arrayContaining(["data-source-cleartext", "data-source-no-fields"]),
    );
    d.dataSources[0]!.baseUrl = "";
    expect(rules(d)).toContain("data-source-no-url");
  });
  it("reports an invalid source", () => {
    const d = structuredClone(fitlyRest);
    d.dataSources[0]!.headers = { Authorization: "Bearer abc" };
    expect(rules(d)).toContain("invalid-data-source");
  });
});

describe("forms", () => {
  const form = (d: typeof fitlyForm) =>
    d.screens.find((s) => s.id === "scr_profile")!.root.children.at(-1)!;
  const field = (d: typeof fitlyForm, name: string) =>
    form(d).children.find((c) => c.name === name)!;
  const formRules = (d: typeof fitlyForm) =>
    lint(d)
      .map((i) => i.rule)
      .filter((r) => /form|field|submit/.test(r));

  it("the signup fixture is clean", () =>
    expect(lint(fitlyForm).filter((i) => i.severity === "error")).toEqual([]));
  it("a form with no key or a repeated key", () => {
    const d = structuredClone(fitlyForm);
    form(d).props.key = "";
    expect(formRules(d)).toContain("invalid-form-name");
    const e = structuredClone(fitlyForm);
    e.screens[0]!.root.children.push({ ...structuredClone(form(e)), id: "nd_dup" });
    expect(formRules(e)).toContain("duplicate-form");
  });
  it("a form nobody can submit, and a submit that does nothing", () => {
    const d = structuredClone(fitlyForm);
    form(d).children = form(d).children.filter((c) => c.type !== "Button");
    expect(formRules(d)).toContain("form-no-submit");
    const e = structuredClone(fitlyForm);
    form(e).events = {};
    expect(formRules(e)).toContain("form-submit-does-nothing");
  });
  it("a submit button outside any form", () => {
    const d = structuredClone(fitlyForm);
    d.screens[0]!.root.children.push({
      id: "nd_lone",
      type: "Button",
      name: "Lone",
      props: { label: "x", submit: true },
      events: {},
      children: [],
    });
    expect(formRules(d)).toContain("submit-outside-form");
  });
  it("validators with no form or no field name are ignored, so they are flagged", () => {
    const d = structuredClone(fitlyForm);
    d.screens[0]!.root.children.push({
      id: "nd_loose",
      type: "TextField",
      name: "Loose",
      props: { required: true },
      events: {},
      children: [],
    });
    expect(formRules(d)).toContain("field-outside-form");
    const e = structuredClone(fitlyForm);
    delete field(e, "Email").props.field;
    expect(formRules(e)).toContain("field-no-name");
  });
  it("bad field names and duplicates", () => {
    const d = structuredClone(fitlyForm);
    field(d, "Email").props.field = "valid";
    field(d, "Password").props.field = "9x";
    expect(formRules(d).filter((r) => r === "invalid-field-name")).toHaveLength(2);
    const e = structuredClone(fitlyForm);
    field(e, "Password").props.field = "email";
    expect(formRules(e)).toContain("duplicate-field");
  });
  it("bad validator settings and a rule that cannot be checked", () => {
    const d = structuredClone(fitlyForm);
    field(d, "Password").props.minLength = "lots";
    expect(formRules(d)).toContain("field-settings");
    const e = structuredClone(fitlyForm);
    field(e, "Confirm").props.rule = "$form.signup.nope == 1";
    expect(formRules(e)).toContain("field-rule");
    const f = structuredClone(fitlyForm);
    field(f, "Confirm").props.rule = "$form.signup.password";
    expect(lint(f).find((i) => i.rule === "field-rule")?.message).toMatch(/not true or false/);
  });
  it("a rule may read variables and this screen's forms only; names that join up clash", () => {
    const d = structuredClone(fitlyForm);
    field(d, "Confirm").props.rule = "$route.id == 1";
    expect(formRules(d)).toContain("field-rule");
    const e = structuredClone(fitlyForm);
    form(e).props.key = "a";
    field(e, "Email").props.field = "b_c";
    const second = structuredClone(form(e));
    second.id = "nd_second";
    second.props.key = "a_b";
    second.children.forEach((c, i) => {
      c.id = `nd_second_${i}`;
    });
    second.children[0]!.props.field = "c";
    e.screens.find((s) => s.id === "scr_profile")!.root.children.push(second);
    expect(lint(e).map((i) => i.rule)).toContain("generated-name-clash");
  });
  it("a fetch can only send a form on its own screen", () => {
    const d = structuredClone(fitlyForm);
    d.screens[0]!.root.children.push({
      id: "nd_other",
      type: "Button",
      name: "Other",
      props: { label: "x" },
      events: { onClick: [{ type: "fetch", source: "signup", form: "signup", onError: [] }] },
      children: [],
    });
    expect(formRules(d)).toContain("form-other-screen");
  });
  it("checks $form in bindings and the form a fetch sends", () => {
    const d = structuredClone(fitlyForm);
    d.screens[0]!.root.children.push({
      id: "nd_t",
      type: "Text",
      name: "T",
      props: { text: "=$form.signup.email.error" },
      events: {},
      children: [],
    });
    expect(lint(d).filter((i) => i.rule === "binding-error")).toEqual([]);
    const e = structuredClone(fitlyForm);
    form(e).events.onSubmit = [{ type: "fetch", source: "signup", form: "nope", onError: [] }];
    expect(formRules(e)).toContain("unknown-form");
    const g = structuredClone(fitlyForm);
    form(g).events.onSubmit = [{ type: "fetch", source: "members", form: "signup", onError: [] }];
    expect(formRules(g)).toContain("form-body-needs-post");
  });
});
