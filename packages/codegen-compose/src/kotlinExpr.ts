import { kotlinString } from "@pocketloom/codegen-core";
import {
  bindingSource,
  type Expr,
  isBinding,
  isDataVar,
  isFormVar,
  isItemVar,
  isRouteVar,
  literalText,
  parse,
  typeCheck,
  typesOf,
} from "@pocketloom/expression";
import type { Project } from "@pocketloom/ppm";

export type KType = "string" | "number" | "boolean";
export interface KExpr {
  code: string;
  type: KType;
}

const double = (n: number) => {
  const s = String(n);
  return /^-?\d+$/.test(s) ? `${s}.0` : s;
};
/** Value as a Kotlin String: numbers print like JS (3, not 3.0). */
export const asString = (e: KExpr): string =>
  e.type === "string" ? e.code : e.type === "number" ? `fmt(${e.code})` : `${e.code}.toString()`;

const FIELD = (name: string) => `AppState.${name}`;

/**
 * Where `$form.*` reads come from. "screen": the screen's ViewModel (`vm.form_<key>_<field>`). "rule": inside the
 * ViewModel itself while a validation rule is built, where a field's shown error reads as "" and the form as valid.
 */
export type FormMode = "screen" | "rule";

/** The ViewModel member that holds a form variable (`form.<key>.<field>[.error]` or `form.<key>.valid`). */
export function formMember(name: string): string {
  const [, key, field, err] = name.split(".");
  if (field === "valid") return `form_${key}_valid`;
  return `form_${key}_${field}${err === "error" ? "_error" : ""}`;
}

/** Translates a parsed, type-checked expression to Kotlin. State numbers are Doubles. */
export function toKotlin(e: Expr, types: Record<string, KType>, forms: FormMode = "screen"): KExpr {
  switch (e.k) {
    case "num":
      return { code: double(e.v), type: "number" };
    case "str":
      return { code: kotlinString(e.v), type: "string" };
    case "bool":
      return { code: String(e.v), type: "boolean" };
    case "state":
      // A list row's field: `item` is the lambda parameter of the enclosing `items(...) { item -> }`.
      if (isItemVar(e.name))
        return { code: `item.${e.name.slice(5)}`, type: types[e.name] ?? "string" };
      if (isDataVar(e.name)) {
        // data.<source>.<loading|error|count>
        const [, src, prop] = e.name.split(".");
        const st = `Data.${src}`;
        return prop === "loading"
          ? { code: `(${st} is UiState.Loading)`, type: "boolean" }
          : prop === "error"
            ? { code: `(${st} is UiState.Error)`, type: "boolean" }
            : { code: `((${st} as? UiState.Success)?.rows?.size ?: 0).toDouble()`, type: "number" };
      }
      if (isFormVar(e.name)) {
        const type = types[e.name] ?? "string";
        if (forms === "rule")
          return e.name.endsWith(".valid")
            ? { code: "true", type: "boolean" }
            : e.name.endsWith(".error")
              ? { code: '""', type: "string" }
              : { code: formMember(e.name), type };
        return { code: `vm.${formMember(e.name)}`, type };
      }
      if (isRouteVar(e.name))
        return { code: `navigator.arg(${kotlinString(e.name.slice(6))})`, type: "string" };
      return { code: FIELD(e.name), type: types[e.name] ?? "string" };
    case "tpl": {
      const parts = e.parts.map((p) =>
        typeof p === "string" ? kotlinString(p) : asString(toKotlin(p, types, forms)),
      );
      return { code: parts.length ? `(${parts.join(" + ")})` : '""', type: "string" };
    }
    case "un": {
      const inner = toKotlin(e.e, types, forms);
      return { code: `(${e.op}${inner.code})`, type: e.op === "!" ? "boolean" : "number" };
    }
    case "call": {
      const a = e.args.map((x) => toKotlin(x, types, forms));
      const s0 = a[0] ? asString(a[0]) : '""';
      switch (e.fn) {
        case "upper":
          return { code: `(${s0}).uppercase()`, type: "string" };
        case "lower":
          return { code: `(${s0}).lowercase()`, type: "string" };
        case "length":
          return { code: `(${s0}).length.toDouble()`, type: "number" };
        case "isEmpty":
          return { code: `(${s0}).isEmpty()`, type: "boolean" };
        case "min":
          return { code: `minOf(${a[0]!.code}, ${a[1]!.code})`, type: "number" };
        default:
          return { code: `maxOf(${a[0]!.code}, ${a[1]!.code})`, type: "number" };
      }
    }
    case "bin": {
      const l = toKotlin(e.l, types, forms);
      const r = toKotlin(e.r, types, forms);
      if (e.op === "+" && (l.type === "string" || r.type === "string"))
        return { code: `(${asString(l)} + ${asString(r)})`, type: "string" };
      const bool = ["&&", "||", "==", "!=", "<", ">", "<=", ">="].includes(e.op);
      return { code: `(${l.code} ${e.op} ${r.code})`, type: bool ? "boolean" : "number" };
    }
  }
}

export interface Compiled {
  ok: boolean;
  expr: KExpr;
}
const FALLBACK: Record<KType, string> = { string: '""', number: "0.0", boolean: "false" };

/** Compiles `src` and coerces it to `want` (null = keep as is). Invalid input yields a typed zero value, never broken Kotlin. */
export function compile(
  src: string,
  doc: Pick<Project, "state">,
  want: KType | null,
  forms: FormMode = "screen",
): Compiled {
  const types = typesOf(doc.state) as Record<string, KType>;
  try {
    const parsed = parse(src);
    typeCheck(parsed, types);
    const k = toKotlin(parsed, types, forms);
    if (want && k.type !== want) return { ok: false, expr: { code: FALLBACK[want], type: want } };
    return { ok: true, expr: k };
  } catch {
    const type = want ?? "string";
    return { ok: false, expr: { code: FALLBACK[type], type } };
  }
}

/** A string prop as Kotlin: a literal, or its binding compiled to a String expression. */
export function stringProp(value: unknown, doc: Pick<Project, "state">): string {
  const v = typeof value === "string" ? value : value == null ? "" : String(value);
  if (!isBinding(v)) return kotlinString(literalText(v));
  const c = compile(bindingSource(v), doc, null);
  return c.ok ? asString(c.expr) : '""';
}
