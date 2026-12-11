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
      if (!name.startsWith("$state.") || name.length <= 7)
        throw new ExprError("Expected $state.<name>", pos);
      out.push({ t: "state", v: name.slice(7), pos });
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
