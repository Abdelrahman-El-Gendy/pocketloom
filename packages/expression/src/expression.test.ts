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
