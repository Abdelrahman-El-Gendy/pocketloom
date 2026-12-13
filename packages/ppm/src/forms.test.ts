import { describe, expect, it } from "vitest";
import {
  enclosingForm,
  fieldSettingsProblem,
  fitlyForm,
  formNameProblem,
  formsOf,
  limitOf,
  Project,
  patternMatches,
  patternProblem,
  usableForms,
  validateValue,
} from "./index";

describe("forms", () => {
  it("the fixture is a valid document", () =>
    expect(Project.safeParse(fitlyForm).success).toBe(true));

  it("finds the form, its fields and the enclosing form of its button", () => {
    const f = formsOf(fitlyForm);
    expect(f).toHaveLength(1);
    expect(f[0]!.key).toBe("signup");
    expect(f[0]!.fields.map((x) => x.name)).toEqual(["email", "password", "confirm"]);
    expect(enclosingForm(fitlyForm, "nd_signup_submit")).toBe("signup");
    expect(enclosingForm(fitlyForm, "nd_stats_reload")).toBeNull();
  });

  it("skips a form with no key and a field with no name", () => {
    const d = structuredClone(fitlyForm);
    const form = d.screens.find((s) => s.id === "scr_profile")!.root.children.at(-1)!;
    form.children[0]!.props.field = "";
    expect(formsOf(d)[0]!.fields.map((x) => x.name)).toEqual(["password", "confirm"]);
    form.props.key = "";
    expect(formsOf(d)).toEqual([]);
  });
});

describe("validateValue", () => {
  it("required only matters for an empty value; other validators skip empty optional fields", () => {
    expect(validateValue({ required: true }, "")).toBe("Required");
    expect(validateValue({ required: true }, "x")).toBeNull();
    expect(validateValue({ email: true, minLength: "5" }, "")).toBeNull();
  });
  it("email", () => {
    expect(validateValue({ email: true }, "a@b.co")).toBeNull();
    for (const bad of ["a", "a@b", "a b@c.de", "@b.co"])
      expect(validateValue({ email: true }, bad)).toMatch(/email/);
    expect(validateValue({ email: true }, "a@b..co")).toMatch(/email/);
  });
  it("email matching stays fast on hostile input", () => {
    const t = Date.now();
    validateValue({ email: true }, `a@${"!.".repeat(50000)}\n`);
    expect(Date.now() - t).toBeLessThan(500);
  });
  it("length limits count characters", () => {
    expect(validateValue({ minLength: "3" }, "ab")).toBe("At least 3 characters");
    expect(validateValue({ maxLength: 3 }, "abcd")).toBe("At most 3 characters");
    expect(validateValue({ minLength: "3", maxLength: "3" }, "abc")).toBeNull();
  });
  it("number range needs a number, then compares", () => {
    expect(validateValue({ min: "1", max: "10" }, "abc")).toBe("Enter a number");
    expect(validateValue({ min: "1", max: "10" }, "0")).toBe("Must be at least 1");
    expect(validateValue({ min: "1", max: "10" }, "11")).toBe("Must be at most 10");
    expect(validateValue({ min: "1", max: "10" }, "-0.5")).toBe("Must be at least 1");
    expect(validateValue({ min: "1", max: "10" }, "5.5")).toBeNull();
    expect(validateValue({ min: "1" }, "1e3")).toBe("Enter a number");
  });
  it("pattern must match the whole value", () => {
    expect(validateValue({ pattern: "[a-z]+" }, "abc")).toBeNull();
    expect(validateValue({ pattern: "[a-z]+" }, "abc1")).toMatch(/format/);
    expect(validateValue({ pattern: "a|b" }, "ab")).toMatch(/format/);
  });
  it("a custom message replaces any built-in text", () => {
    expect(validateValue({ required: true, message: "Say something" }, "")).toBe("Say something");
    expect(validateValue({ email: true, message: "Bad" }, "x")).toBe("Bad");
  });
  it("first failing validator wins", () => {
    expect(validateValue({ email: true, minLength: "20" }, "x")).toMatch(/email/);
  });
});

describe("settings and patterns", () => {
  it("limitOf reads numbers typed as text", () => {
    expect(limitOf("12")).toBe(12);
    expect(limitOf(" 3.5 ")).toBe(3.5);
    expect(limitOf("")).toBeNull();
    expect(limitOf("x")).toBeNull();
    expect(limitOf(undefined)).toBeNull();
  });
  it("lengths must be whole numbers, zero or more", () => {
    expect(fieldSettingsProblem({ minLength: "2.5" })).toMatch(/whole number/);
    expect(fieldSettingsProblem({ maxLength: "-1" })).toMatch(/whole number/);
    expect(fieldSettingsProblem({ min: "2.5", max: "9.5" })).toBeNull();
  });
  it("keeps only the forms and fields generated code can name", () => {
    const d = structuredClone(fitlyForm);
    const form = d.screens.find((s) => s.id === "scr_profile")!.root.children.at(-1)!;
    form.children[0]!.props.field = "a b";
    form.children[1]!.props.field = "valid";
    form.children[2]!.props.field = "x_touched";
    expect(usableForms(d)[0]!.fields).toEqual([]);
    expect(formNameProblem("x_error")).toMatch(/cannot end/);
    expect(formNameProblem("ok_name")).toBeNull();
  });
  it("reports bad settings", () => {
    expect(fieldSettingsProblem({ minLength: "x" })).toMatch(/minLength must be a number/);
    expect(fieldSettingsProblem({ minLength: "5", maxLength: "2" })).toMatch(/above maxLength/);
    expect(fieldSettingsProblem({ min: "9", max: "1" })).toMatch(/above max/);
    expect(
      fieldSettingsProblem({ minLength: "1", maxLength: "2", min: "", pattern: "a+" }),
    ).toBeNull();
  });
  it("accepts the portable regex subset and refuses the rest", () => {
    expect(patternProblem("^[A-Za-z0-9._-]+@(x|y)\\.com$")).toBeNull();
    expect(patternProblem("(?:ab)+\\d\\.")).toBeNull();
    expect(patternProblem("(?=a)b")).toMatch(/Look-around/);
    expect(patternProblem("(?<n>a)")).toMatch(/named groups/);
    expect(patternProblem("(a)\\1")).toMatch(/not supported/);
    expect(patternProblem("\\p{L}")).toMatch(/not supported/);
    expect(patternProblem("a\\")).toMatch(/backslash/);
    expect(patternProblem("[a-")).toMatch(/not a valid pattern/);
  });
  it("an unusable pattern never blocks a value", () =>
    expect(patternMatches("[a-", "x")).toBe(true));
});
