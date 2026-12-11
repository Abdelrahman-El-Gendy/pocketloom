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
  displayText,
  initialEnv,
  isBinding,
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
