import type { ReactNode } from "react";

const KEYWORDS = new Set([
  "package",
  "import",
  "fun",
  "val",
  "var",
  "class",
  "object",
  "interface",
  "if",
  "else",
  "when",
  "return",
  "by",
  "in",
  "is",
  "private",
  "internal",
  "public",
  "override",
]);
const RE =
  /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")|(@[A-Za-z]+)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b/g;

/** Tiny Kotlin highlighter using the design system's --code-* tokens (classes in app.css). */
export function highlightKotlin(src: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of src.matchAll(RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(src.slice(last, i));
    const [text, cmt, str, ann, num, word] = m;
    let cls: string | null = null;
    if (cmt) cls = "tok-cmt";
    else if (str) cls = "tok-str";
    else if (ann) cls = "tok-fn";
    else if (num) cls = "tok-num";
    else if (word && KEYWORDS.has(word)) cls = "tok-kw";
    else if (word && /^[A-Z]/.test(word)) cls = "tok-type";
    out.push(
      cls ? (
        <span key={key++} className={cls}>
          {text}
        </span>
      ) : (
        text
      ),
    );
    last = i + text.length;
  }
  if (last < src.length) out.push(src.slice(last));
  return out;
}
