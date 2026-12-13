import { describe, expect, it } from "vitest";
import { ExprError, evaluate, parse, typeCheck } from "./index";

const ev = (s: string, env = {}) => evaluate(parse(s), env);
describe("expression", () => {
  it("arithmetic precedence", () => expect(ev("1 + 2 * 3")).toBe(7));
  it("parentheses and unary", () => expect(ev("-(1 + 2) * 2")).toBe(-6));
  it("comparison & boolean", () =>
    expect(ev("$state.n > 2 && !$state.off", { n: 3, off: false })).toBe(true));
  it("template strings", () =>
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the expression language uses ${} inside backtick templates
    expect(ev("`Hi ${upper($state.name)}!`", { name: "bo" })).toBe("Hi BO!"));
  it("functions", () => expect(ev("max(2, length('abcd'))")).toBe(4));
  it("reports error positions", () => {
    try {
      parse("1 + * 2");
      throw new Error("no");
    } catch (e) {
      expect(e).toBeInstanceOf(ExprError);
      expect((e as ExprError).pos).toBe(4);
    }
  });
  it("unterminated string", () => expect(() => parse("'abc")).toThrow(/Unterminated/));
  it("unknown identifier", () => expect(() => parse("foo")).toThrow(/Unknown identifier/));
  it("type checks", () => {
    expect(typeCheck(parse("$state.n + 1"), { n: "number" })).toBe("number");
    expect(() => typeCheck(parse("$state.s && true"), { s: "string" })).toThrow(/Expected boolean/);
    expect(() => typeCheck(parse("$state.x"), {})).toThrow(/Unknown state/);
    expect(() => typeCheck(parse("1 == 'a'"), {})).toThrow(/Cannot compare/);
  });
});

import {
  check,
  dataVars,
  displayText,
  formVars,
  initialEnv,
  isBinding,
  isItemVar,
  itemVars,
  literalText,
  routeParams,
  routeVars,
} from "./index";

describe("bindings", () => {
  const vars = [
    { name: "name", type: "string" as const, initial: "Ana" },
    { name: "count", type: "number" as const, initial: 2 },
    { name: "on", type: "boolean" as const, initial: null },
  ];
  it("distinguishes bindings from literals, with == as the escape", () => {
    expect(isBinding("=1+1")).toBe(true);
    expect(isBinding("hello")).toBe(false);
    expect(isBinding("==x")).toBe(false);
    expect(literalText("==x")).toBe("=x");
    expect(literalText("plain")).toBe("plain");
  });
  it("evaluates against initial state, with zero values for null initials", () => {
    expect(initialEnv(vars)).toEqual({ name: "Ana", count: 2, on: false });
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression templates
    expect(displayText("=`Hi ${$state.name} x${$state.count + 1}`", vars)).toBe("Hi Ana x3");
    expect(displayText("Hello", vars)).toBe("Hello");
    expect(displayText("=$state.missing", vars)).toBe("=$state.missing");
  });
  it("check reports type errors with a position and never throws", () => {
    expect(check("$state.count + 1", vars)).toEqual({ ok: true, type: "number" });
    const bad = check("$state.name && true", vars);
    expect(bad.ok).toBe(false);
    expect(check("1 +", vars).ok).toBe(false);
    expect(check("$state.nope", vars)).toMatchObject({
      ok: false,
      message: expect.stringContaining("Unknown state"),
    });
  });
});

describe("route parameters", () => {
  it("lists :params", () => {
    expect(routeParams("/a/:id/b/:slug")).toEqual(["id", "slug"]);
    expect(routeParams("/plain")).toEqual([]);
  });
  it("$route.<name> type-checks as a string and evaluates", () => {
    const vars = routeVars("/w/:id");
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax, not a JS template
    expect(check("`#${$route.id}`", vars)).toMatchObject({ ok: true, type: "string" });
    expect(check("$route.nope", vars).ok).toBe(false);
    expect(check("$route.id + 1", vars)).toMatchObject({ ok: true, type: "string" });
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax, not a JS template
    expect(displayText("=`Workout ${$route.id}`", vars)).toBe("Workout ");
  });
  it("rejects a bare $route and unknown namespaces", () => {
    expect(check("$route.", []).ok).toBe(false);
    expect(check("$other.x", []).ok).toBe(false);
  });
});

describe("list item fields", () => {
  const fields = [
    { name: "title", type: "string" as const },
    { name: "reps", type: "number" as const },
    { name: "done", type: "boolean" as const },
  ];
  it("exposes fields as item.<name> with the row's values", () => {
    const vars = itemVars(fields, { title: "Squat", reps: 5, done: true });
    expect(vars.map((v) => v.name)).toEqual(["item.title", "item.reps", "item.done"]);
    expect(vars.every((v) => isItemVar(v.name))).toBe(true);
    expect(initialEnv(vars)).toEqual({ "item.title": "Squat", "item.reps": 5, "item.done": true });
  });
  it("falls back to the type's zero for a missing or mismatched value", () => {
    expect(initialEnv(itemVars(fields, { title: 3 as never }))).toEqual({
      "item.title": "",
      "item.reps": 0,
      "item.done": false,
    });
  });
  it("type-checks and evaluates $item.<field>, inside templates too", () => {
    const vars = itemVars(fields, { title: "Squat", reps: 5, done: false });
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression templates, not JS
    expect(check("`${$item.title} x${$item.reps}`", vars)).toMatchObject({
      ok: true,
      type: "string",
    });
    expect(check("$item.reps * 2", vars)).toMatchObject({ ok: true, type: "number" });
    expect(check("$item.reps + $item.title", vars)).toMatchObject({ ok: true, type: "string" });
    expect(check("$item.nope", vars)).toMatchObject({ ok: false });
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression templates, not JS
    expect(displayText("=`${$item.title} x${$item.reps}`", vars)).toBe("Squat x5");
  });
  it("can be mixed with state and route variables", () => {
    const vars = [
      { name: "count", type: "number" as const, initial: 2 },
      ...routeVars("/w/:id"),
      ...itemVars(fields, { reps: 3 }),
    ];
    expect(check("$state.count + $item.reps", vars)).toMatchObject({ ok: true, type: "number" });
  });
  it("rejects a bare $item", () => {
    expect(check("$item.", [])).toMatchObject({ ok: false });
    expect(check("$item", [])).toMatchObject({ ok: false });
  });
});

describe("$data variables", () => {
  const vars = dataVars("users", { loading: true, error: false, count: 3 });
  it("reads loading, error and count", () => {
    expect(check("$data.users.loading", vars)).toMatchObject({ ok: true, type: "boolean" });
    expect(check("$data.users.count + 1", vars)).toMatchObject({ ok: true, type: "number" });
    expect(ev("$data.users.count * 2", { "data.users.count": 3 })).toBe(6);
  });
  it("rejects an unknown property or source", () => {
    expect(() => parse("$data.users.rows")).toThrow(ExprError);
    expect(check("$data.other.count", vars).ok).toBe(false);
  });
});

describe("$form variables", () => {
  const vars = formVars(
    "signup",
    [
      { name: "email", value: "a@b.co", error: "" },
      { name: "age", value: "30", error: "Too young" },
    ],
    false,
  );
  it("reads values, errors and validity", () => {
    expect(check("$form.signup.email", vars)).toMatchObject({ ok: true, type: "string" });
    expect(check("$form.signup.age.error", vars)).toMatchObject({ ok: true, type: "string" });
    expect(check("$form.signup.valid", vars)).toMatchObject({ ok: true, type: "boolean" });
    expect(check("$form.signup.email == $form.signup.age", vars).ok).toBe(true);
    expect(ev("$form.signup.age.error", { "form.signup.age.error": "x" })).toBe("x");
  });
  it("rejects a missing field, an unknown form and a malformed name", () => {
    expect(check("$form.signup.nope", vars).ok).toBe(false);
    expect(check("$form.other.email", vars).ok).toBe(false);
    expect(() => parse("$form.signup")).toThrow(ExprError);
    expect(() => parse("$form.signup.email.value")).toThrow(ExprError);
  });
});
