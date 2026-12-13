export type Type = "string" | "number" | "boolean" | "any";
export type Expr =
  | { k: "num"; v: number; pos: number }
  | { k: "str"; v: string; pos: number }
  | { k: "bool"; v: boolean; pos: number }
  | { k: "state"; name: string; pos: number }
  | { k: "un"; op: "!" | "-"; e: Expr; pos: number }
  | { k: "bin"; op: string; l: Expr; r: Expr; pos: number }
  | { k: "call"; fn: string; args: Expr[]; pos: number }
  | { k: "tpl"; parts: (string | Expr)[]; pos: number };

export class ExprError extends Error {
  constructor(
    message: string,
    public pos: number,
  ) {
    super(`${message} at ${pos}`);
  }
}

type Tok = { t: "num" | "str" | "id" | "state" | "op" | "tpl" | "eof"; v: string; pos: number };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const pos = i;
    if (/[0-9]/.test(c)) {
      let j = i;
      while (/[0-9.]/.test(src[j] ?? "")) j++;
      out.push({ t: "num", v: src.slice(i, j), pos });
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1,
        s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\") j++;
        s += src[j] ?? "";
        j++;
      }
      if (j >= src.length) throw new ExprError("Unterminated string", pos);
      out.push({ t: "str", v: s, pos });
      i = j + 1;
      continue;
    }
    if (c === "`") {
      const j = src.indexOf("`", i + 1);
      if (j < 0) throw new ExprError("Unterminated template", pos);
      out.push({ t: "tpl", v: src.slice(i + 1, j), pos });
      i = j + 1;
      continue;
    }
    if (c === "$") {
      let j = i + 1;
      while (/[A-Za-z0-9_.]/.test(src[j] ?? "")) j++;
      const name = src.slice(i, j);
      const route = name.startsWith("$route.") && name.length > 7;
      const item = name.startsWith("$item.") && name.length > 6;
      const data = /^\$data\.[A-Za-z_][A-Za-z0-9_]*\.(loading|error|count)$/.test(name);
      const form = /^\$form\.[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*(\.error)?$/.test(name);
      if (!route && !item && !data && !form && (!name.startsWith("$state.") || name.length <= 7))
        throw new ExprError(
          "Expected $state.<name>, $route.<param>, $item.<field>, $data.<source>.loading|error|count or $form.<form>.<field>|valid",
          pos,
        );
      // Route parameters and list-item fields share the state node under a "route." / "item."
      // prefix (no variable name can contain a dot).
      out.push({
        t: "state",
        v: route
          ? `route.${name.slice(7)}`
          : item
            ? `item.${name.slice(6)}`
            : data
              ? `data.${name.slice(6)}`
              : form
                ? `form.${name.slice(6)}`
                : name.slice(7),
        pos,
      });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (/[A-Za-z0-9_]/.test(src[j] ?? "")) j++;
      out.push({ t: "id", v: src.slice(i, j), pos });
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "&&", "||"].includes(two)) {
      out.push({ t: "op", v: two, pos });
      i += 2;
      continue;
    }
    if ("+-*/<>!(),".includes(c)) {
      out.push({ t: "op", v: c, pos });
      i++;
      continue;
    }
    throw new ExprError(`Unexpected character '${c}'`, pos);
  }
  out.push({ t: "eof", v: "", pos: src.length });
  return out;
}

const PREC: Record<string, number> = {
  "||": 1,
  "&&": 2,
  "==": 3,
  "!=": 3,
  "<": 4,
  ">": 4,
  "<=": 4,
  ">=": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
};

export function parse(src: string): Expr {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p]!;
  const next = () => toks[p++]!;
  const expect = (v: string) => {
    const t = next();
    if (t.v !== v || t.t !== "op") throw new ExprError(`Expected '${v}'`, t.pos);
  };
  function primary(): Expr {
    const t = next();
    switch (t.t) {
      case "num":
        return { k: "num", v: Number(t.v), pos: t.pos };
      case "str":
        return { k: "str", v: t.v, pos: t.pos };
      case "state":
        return { k: "state", name: t.v, pos: t.pos };
      case "tpl": {
        const parts: (string | Expr)[] = [];
        const re = /\$\{([^}]*)\}/g;
        let last = 0;
        for (let m = re.exec(t.v); m; m = re.exec(t.v)) {
          if (m.index > last) parts.push(t.v.slice(last, m.index));
          try {
            parts.push(parse(m[1]!));
          } catch (e) {
            if (e instanceof ExprError)
              throw new ExprError(e.message, t.pos + 1 + m.index + 2 + e.pos);
            throw e;
          }
          last = m.index + m[0].length;
        }
        if (last < t.v.length) parts.push(t.v.slice(last));
        return { k: "tpl", parts, pos: t.pos };
      }
      case "id":
        if (t.v === "true" || t.v === "false") return { k: "bool", v: t.v === "true", pos: t.pos };
        if (peek().v === "(" && peek().t === "op") {
          next();
          const args: Expr[] = [];
          if (!(peek().t === "op" && peek().v === ")")) {
            do {
              args.push(expr(0));
            } while (peek().v === "," && peek().t === "op" && next());
          }
          expect(")");
          return { k: "call", fn: t.v, args, pos: t.pos };
        }
        throw new ExprError(`Unknown identifier '${t.v}'`, t.pos);
      case "op":
        if (t.v === "(") {
          const e = expr(0);
          expect(")");
          return e;
        }
        if (t.v === "!" || t.v === "-") return { k: "un", op: t.v, e: primary(), pos: t.pos };
        throw new ExprError(`Unexpected '${t.v}'`, t.pos);
      default:
        throw new ExprError("Unexpected end of expression", t.pos);
    }
  }
  function expr(min: number): Expr {
    let l = primary();
    for (;;) {
      const t = peek();
      const pr = t.t === "op" ? PREC[t.v] : undefined;
      if (pr === undefined || pr <= min - 1 || pr < min) break;
      next();
      const r = expr(pr + 1);
      l = { k: "bin", op: t.v, l, r, pos: t.pos };
    }
    return l;
  }
  const e = expr(0);
  if (peek().t !== "eof") throw new ExprError(`Unexpected '${peek().v}'`, peek().pos);
  return e;
}

export type Env = Record<string, string | number | boolean>;
const FNS: Record<
  string,
  {
    ret: Type;
    run: (a: Array<string | number | boolean>) => string | number | boolean;
    arity: number;
  }
> = {
  upper: { ret: "string", arity: 1, run: (a) => String(a[0]).toUpperCase() },
  lower: { ret: "string", arity: 1, run: (a) => String(a[0]).toLowerCase() },
  length: { ret: "number", arity: 1, run: (a) => String(a[0]).length },
  min: { ret: "number", arity: 2, run: (a) => Math.min(Number(a[0]), Number(a[1])) },
  max: { ret: "number", arity: 2, run: (a) => Math.max(Number(a[0]), Number(a[1])) },
  isEmpty: { ret: "boolean", arity: 1, run: (a) => String(a[0]).length === 0 },
};

export function evaluate(e: Expr, env: Env): string | number | boolean {
  switch (e.k) {
    case "num":
    case "str":
    case "bool":
      return e.v;
    case "state": {
      const v = env[e.name];
      if (v === undefined) throw new ExprError(`Unknown state '${e.name}'`, e.pos);
      return v;
    }
    case "un": {
      const v = evaluate(e.e, env);
      return e.op === "!" ? !v : -(v as number);
    }
    case "call":
      return FNS[e.fn]!.run(e.args.map((a) => evaluate(a, env)));
    case "tpl":
      return e.parts.map((p) => (typeof p === "string" ? p : String(evaluate(p, env)))).join("");
    case "bin": {
      if (e.op === "&&") return Boolean(evaluate(e.l, env)) && Boolean(evaluate(e.r, env));
      if (e.op === "||") return Boolean(evaluate(e.l, env)) || Boolean(evaluate(e.r, env));
      const l = evaluate(e.l, env);
      const r = evaluate(e.r, env);
      switch (e.op) {
        case "+":
          return typeof l === "number" && typeof r === "number" ? l + r : `${l}${r}`;
        case "-":
          return Number(l) - Number(r);
        case "*":
          return Number(l) * Number(r);
        case "/":
          return Number(l) / Number(r);
        case "==":
          return l === r;
        case "!=":
          return l !== r;
        case "<":
          return l < r;
        case ">":
          return l > r;
        case "<=":
          return l <= r;
        default:
          return l >= r;
      }
    }
  }
}

export function typeCheck(e: Expr, vars: Record<string, Type>): Type {
  const want = (t: Type, w: Type, pos: number) => {
    if (t !== "any" && t !== w) throw new ExprError(`Expected ${w} but got ${t}`, pos);
  };
  switch (e.k) {
    case "num":
      return "number";
    case "str":
      return "string";
    case "bool":
      return "boolean";
    case "state": {
      const t = vars[e.name];
      if (!t) throw new ExprError(`Unknown state '${e.name}'`, e.pos);
      return t;
    }
    case "tpl":
      for (const p of e.parts) if (typeof p !== "string") typeCheck(p, vars);
      return "string";
    case "un": {
      const t = typeCheck(e.e, vars);
      want(t, e.op === "!" ? "boolean" : "number", e.e.pos);
      return e.op === "!" ? "boolean" : "number";
    }
    case "call": {
      const f = FNS[e.fn];
      if (!f) throw new ExprError(`Unknown function '${e.fn}'`, e.pos);
      if (e.args.length !== f.arity)
        throw new ExprError(`${e.fn} expects ${f.arity} argument(s)`, e.pos);
      for (const a of e.args) typeCheck(a, vars);
      return f.ret;
    }
    case "bin": {
      const l = typeCheck(e.l, vars),
        r = typeCheck(e.r, vars);
      if (e.op === "&&" || e.op === "||") {
        want(l, "boolean", e.l.pos);
        want(r, "boolean", e.r.pos);
        return "boolean";
      }
      if (e.op === "==" || e.op === "!=") {
        if (l !== "any" && r !== "any" && l !== r)
          throw new ExprError(`Cannot compare ${l} with ${r}`, e.pos);
        return "boolean";
      }
      if (e.op === "+" && (l === "string" || r === "string")) return "string";
      want(l, "number", e.l.pos);
      want(r, "number", e.r.pos);
      return ["<", ">", "<=", ">="].includes(e.op) ? "boolean" : "number";
    }
  }
}

/* ---- Bindings -------------------------------------------------------------------------
 * A string prop whose value starts with "=" is an expression ("=`Hi ${$state.name}`");
 * anything else is a literal. A literal that really starts with "=" is written "==".
 */
export const isBinding = (v: unknown): v is string =>
  typeof v === "string" && v.startsWith("=") && !v.startsWith("==");
export const bindingSource = (v: string): string => v.slice(1);
/** The literal text a non-binding string stands for ("==x" is the text "=x"). */
export const literalText = (v: string): string => (v.startsWith("==") ? v.slice(1) : v);

export interface StateVar {
  name: string;
  type: "string" | "number" | "boolean";
  initial: string | number | boolean | null;
}
export const VAR_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Kotlin hard keywords: valid identifiers in the editor but not usable as generated field names. */
export const RESERVED_NAMES: ReadonlySet<string> = new Set([
  "as",
  "break",
  "class",
  "continue",
  "do",
  "else",
  "false",
  "for",
  "fun",
  "if",
  "in",
  "interface",
  "is",
  "null",
  "object",
  "package",
  "return",
  "super",
  "this",
  "throw",
  "true",
  "try",
  "typealias",
  "typeof",
  "val",
  "var",
  "when",
  "while",
]);
/** Why `name` cannot be a variable name, or null when it is fine. */
export function variableNameProblem(name: string, existing: readonly string[] = []): string | null {
  if (!VAR_NAME.test(name))
    return "Use letters, digits and underscores, not starting with a digit.";
  if (RESERVED_NAMES.has(name)) return `"${name}" is a reserved word.`;
  if (existing.includes(name)) return `"${name}" already exists.`;
  return null;
}

/** Parameter names in a route pattern: "/item/:id" gives ["id"]. */
export const routeParams = (route: string): string[] =>
  [...route.matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1] as string);
/** A route's parameters as pseudo variables (`route.<name>`, strings, empty at design time) for checking and previews. */
export const routeVars = (route: string): StateVar[] =>
  routeParams(route).map((p) => ({ name: `route.${p}`, type: "string", initial: "" }));
export const isRouteVar = (name: string): boolean => name.startsWith("route.");

/** A collection field as seen inside a list item: `$item.<field>`. */
export interface ItemField {
  name: string;
  type: StateVar["type"];
}
/** The fields of one list row as pseudo variables (`item.<field>`), initial values taken from `row`. */
export const itemVars = (
  fields: readonly ItemField[],
  row: Readonly<Record<string, string | number | boolean | null | undefined>> = {},
): StateVar[] =>
  fields.map((f) => {
    const v = row[f.name];
    return {
      name: `item.${f.name}`,
      type: f.type,
      initial: typeof v === f.type ? (v as never) : null,
    };
  });
/**
 * What a REST data source offers to expressions: `$data.<name>.loading` and `.error` (booleans) and
 * `.count` (rows received). Values depend on the run, so the initial value stands for "not loading, no rows".
 */
export const dataVars = (
  name: string,
  state: { loading: boolean; error: boolean; count: number },
): StateVar[] => [
  { name: `data.${name}.loading`, type: "boolean", initial: state.loading },
  { name: `data.${name}.error`, type: "boolean", initial: state.error },
  { name: `data.${name}.count`, type: "number", initial: state.count },
];
export const isDataVar = (name: string): boolean => name.startsWith("data.");

/**
 * What a form offers to expressions: `$form.<key>.<field>` (the text typed), `$form.<key>.<field>.error`
 * (the message shown under it, empty when none) and `$form.<key>.valid` (every field passes).
 */
export const formVars = (
  key: string,
  fields: readonly { name: string; value: string; error: string }[],
  valid: boolean,
): StateVar[] => [
  { name: `form.${key}.valid`, type: "boolean", initial: valid },
  ...fields.flatMap((f): StateVar[] => [
    { name: `form.${key}.${f.name}`, type: "string", initial: f.value },
    { name: `form.${key}.${f.name}.error`, type: "string", initial: f.error },
  ]),
];
export const isFormVar = (name: string): boolean => name.startsWith("form.");
export const isItemVar = (name: string): boolean => name.startsWith("item.");

export const typesOf = (vars: readonly StateVar[]): Record<string, Type> =>
  Object.fromEntries(vars.map((v) => [v.name, v.type]));

/** Initial values as an evaluation environment (null/mismatched initials fall back to the type's zero). */
export function initialEnv(vars: readonly StateVar[]): Env {
  const env: Env = {};
  for (const v of vars) {
    const ok = typeof v.initial === v.type;
    env[v.name] = ok ? (v.initial as string | number | boolean) : zeroOf(v.type);
  }
  return env;
}
export const zeroOf = (t: StateVar["type"]): string | number | boolean =>
  t === "string" ? "" : t === "number" ? 0 : false;

export type Checked = { ok: true; type: Type } | { ok: false; message: string; pos: number };
/** Parses and type-checks `src` against `vars`; never throws. */
export function check(src: string, vars: readonly StateVar[]): Checked {
  try {
    return { ok: true, type: typeCheck(parse(src), typesOf(vars)) };
  } catch (e) {
    if (e instanceof ExprError) return { ok: false, message: e.message, pos: e.pos };
    throw e;
  }
}

/** The text a bound-or-literal string shows at design time (initial state); raw source on error. */
export function displayText(value: string, vars: readonly StateVar[]): string {
  if (!isBinding(value)) return literalText(value);
  try {
    return String(evaluate(parse(bindingSource(value)), initialEnv(vars)));
  } catch {
    return value;
  }
}
