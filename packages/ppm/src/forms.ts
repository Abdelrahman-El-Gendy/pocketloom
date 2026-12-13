import type { PpmNode, Project, PropValue } from "./schema";

/**
 * Forms. A `Form` node owns a key (`key` prop); every `TextField` inside it with a `field` name is one of
 * its fields, read as `$form.<key>.<field>`. Validators are plain props on the field, so the editor, the
 * simulator, the generated app and the companion all read the same data. The functions here are the
 * single definition of what each validator means; codegen and the companion mirror them (tests pin this).
 */

export interface FormField {
  name: string;
  nodeId: string;
  nodeName: string;
  props: Record<string, PropValue>;
}
export interface FormInfo {
  key: string;
  nodeId: string;
  screenId: string;
  fields: FormField[];
}

const asStr = (v: PropValue | undefined): string => (typeof v === "string" ? v : "");
const FORM_IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The forms of a document, in screen order. A form without a key, and a field without a name, are skipped. */
export function formsOf(doc: Pick<Project, "screens">): FormInfo[] {
  const out: FormInfo[] = [];
  for (const s of doc.screens) {
    const visit = (n: PpmNode, into: FormInfo | null) => {
      let scope = into;
      if (n.type === "Form") {
        const key = asStr(n.props.key);
        scope = key ? { key, nodeId: n.id, screenId: s.id, fields: [] } : null;
        if (scope) out.push(scope);
      } else if (n.type === "TextField" && scope) {
        const name = asStr(n.props.field);
        if (name) scope.fields.push({ name, nodeId: n.id, nodeName: n.name, props: n.props });
      }
      for (const c of n.children) visit(c, scope);
    };
    visit(s.root, null);
  }
  return out;
}

/** Fields named `valid` would clash with the form-level `$form.<key>.valid`. */
export const FORM_RESERVED_FIELD = "valid";

/** Generated Kotlin adds these endings to a field's members, so a field name may not end in one. */
const MEMBER_SUFFIX = /_(touched|problem|error)$/;

/** Why `name` cannot be a form key or field name, or null. */
export function formNameProblem(name: string): string | null {
  if (!FORM_IDENT.test(name))
    return "Use letters, digits and underscores, not starting with a digit.";
  if (MEMBER_SUFFIX.test(name)) return "Names cannot end in _touched, _problem or _error.";
  return null;
}

/**
 * The forms and fields generated code can safely name: a form whose key is invalid or repeated, a field
 * whose name is invalid, `valid` or repeated, and a `<key>_<field>` pair already taken (`a` + `b_c` and
 * `a_b` + `c` would both be `a_b_c`) are left out, first one wins. Lint reports each of them.
 */
export function usableForms(doc: Pick<Project, "screens">): FormInfo[] {
  const keys = new Set<string>();
  const members = new Set<string>();
  const out: FormInfo[] = [];
  for (const f of formsOf(doc)) {
    if (formNameProblem(f.key) || keys.has(f.key)) continue;
    keys.add(f.key);
    const names = new Set<string>();
    const fields: FormField[] = [];
    for (const x of f.fields) {
      const m = `${f.key}_${x.name}`;
      if (formNameProblem(x.name) || x.name === FORM_RESERVED_FIELD) continue;
      if (names.has(x.name) || members.has(m)) continue;
      names.add(x.name);
      members.add(m);
      fields.push(x);
    }
    out.push({ ...f, fields });
  }
  return out;
}
// No "." inside a domain label, so the label/dot split is unambiguous and matching stays linear (CodeQL js/polynomial-redos).
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

/** A validator limit typed as text in the inspector: a number, or null when blank or not a number. */
export function limitOf(v: PropValue | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && NUMBER.test(v.trim())) return Number(v.trim());
  return null;
}

/**
 * The pattern subset that means the same in JavaScript and Kotlin: no look-around, back-references or
 * named groups, escapes only for `d D w W s S b B` and punctuation. A pattern must match the whole value.
 */
export function patternProblem(src: string): string | null {
  for (let i = 0; i < src.length; i++) {
    const c = src[i] as string;
    if (c === "\\") {
      const n = src[i + 1];
      if (n === undefined) return "A pattern cannot end with a backslash.";
      if (/[A-Za-z0-9]/.test(n) && !"dDwWsSbB".includes(n))
        return `\\${n} is not supported; use \\d \\w \\s or an escaped symbol.`;
      i++;
    } else if (c === "(" && src[i + 1] === "?" && src.slice(i, i + 3) !== "(?:") {
      return "Look-around and named groups are not supported.";
    }
  }
  try {
    new RegExp(`^(?:${src})$`);
  } catch {
    return "This is not a valid pattern.";
  }
  return null;
}

export const patternMatches = (src: string, value: string): boolean => {
  try {
    return new RegExp(`^(?:${src})$`).test(value);
  } catch {
    return true;
  }
};

/** Everything wrong with a field's validator settings, for lint and the inspector. */
export function fieldSettingsProblem(props: Record<string, PropValue>): string | null {
  for (const k of ["minLength", "maxLength", "min", "max"] as const) {
    const v = props[k];
    if (v !== undefined && v !== "" && limitOf(v) === null) return `${k} must be a number.`;
  }
  for (const k of ["minLength", "maxLength"] as const) {
    const n = limitOf(props[k]);
    if (n !== null && (!Number.isInteger(n) || n < 0))
      return `${k} must be a whole number, zero or more.`;
  }
  const min = limitOf(props.minLength);
  const max = limitOf(props.maxLength);
  if (min !== null && max !== null && min > max) return "minLength is above maxLength.";
  const lo = limitOf(props.min);
  const hi = limitOf(props.max);
  if (lo !== null && hi !== null && lo > hi) return "min is above max.";
  const pat = asStr(props.pattern);
  if (pat) return patternProblem(pat);
  return null;
}

/**
 * The first built-in validator that `value` fails, as the text shown under the field, or null when it
 * passes. Order: required, email, range (needs a number), length, pattern. Empty optional fields pass.
 * A `message` prop replaces the default text of any of these. The cross-field `rule` is checked by the caller.
 */
export function validateValue(props: Record<string, PropValue>, value: string): string | null {
  const custom = asStr(props.message);
  const fail = (text: string) => custom || text;
  if (value === "") return props.required === true ? fail("Required") : null;
  if (props.email === true && !EMAIL.test(value)) return fail("Enter a valid email address");
  const lo = limitOf(props.min);
  const hi = limitOf(props.max);
  if (lo !== null || hi !== null) {
    if (!NUMBER.test(value)) return fail("Enter a number");
    const n = Number(value);
    if (lo !== null && n < lo) return fail(`Must be at least ${lo}`);
    if (hi !== null && n > hi) return fail(`Must be at most ${hi}`);
  }
  const min = limitOf(props.minLength);
  if (min !== null && value.length < min) return fail(`At least ${min} characters`);
  const max = limitOf(props.maxLength);
  if (max !== null && value.length > max) return fail(`At most ${max} characters`);
  const pat = asStr(props.pattern);
  if (pat && !patternMatches(pat, value)) return fail("Does not match the expected format");
  return null;
}

/** The key of the form a node sits inside (the nearest enclosing `Form` with a key), or null. */
export function enclosingForm(doc: Pick<Project, "screens">, nodeId: string): string | null {
  const find = (n: PpmNode, key: string | null): string | null | undefined => {
    const here = n.type === "Form" ? asStr(n.props.key) || null : key;
    if (n.id === nodeId) return here;
    for (const c of n.children) {
      const r = find(c, here);
      if (r !== undefined) return r;
    }
    return undefined;
  };
  for (const s of doc.screens) {
    const r = find(s.root, null);
    if (r !== undefined) return r;
  }
  return null;
}
