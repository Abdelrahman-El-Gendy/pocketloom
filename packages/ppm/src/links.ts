import { DEFAULT_LINK_HOST } from "./linkRules";
import type { Project, Screen } from "./schema";

const segments = (path: string): string[] => path.split("/").filter(Boolean);

/** The route with every `:param` replaced by `:`, so two screens that match the same links compare equal. */
export const routeShape = (route: string): string =>
  segments(route)
    .map((s) => (s.startsWith(":") ? ":" : s))
    .join("/");

/** The link that opens `screen`, with `:params` left in place for the author to fill. Null while links are off. */
export function linkFor(doc: Project, screen: Screen): string | null {
  const l = doc.navigation.links;
  if (!l) return null;
  return `${l.scheme}://${l.hosts[0] ?? DEFAULT_LINK_HOST}${screen.route === "/" ? "" : screen.route}`;
}

export interface LinkMatch {
  screenId: string;
  args: Record<string, string>;
}

/**
 * Finds the screen a link opens, or null. The scheme must equal the configured one and, when hosts are set,
 * the host must be one of them. Segments that are written out beat `:params`; ties go to the screen declared
 * first. Parameters are URL-decoded. A query string or fragment is ignored.
 */
export function matchLink(doc: Project, url: string): LinkMatch | null {
  const l = doc.navigation.links;
  if (!l) return null;
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(url.trim());
  if (!m) return null;
  if (m[1]!.toLowerCase() !== l.scheme) return null;
  if (l.hosts.length && !l.hosts.includes(m[2]!.toLowerCase())) return null;
  let parts: string[];
  try {
    parts = segments(m[3] ?? "").map(decodeURIComponent);
  } catch {
    return null;
  }
  let best: { screen: Screen; literals: number; args: Record<string, string> } | null = null;
  for (const s of doc.screens) {
    const want = segments(s.route);
    if (want.length !== parts.length) continue;
    const args: Record<string, string> = {};
    let literals = 0;
    let ok = true;
    for (let i = 0; i < want.length; i++) {
      const w = want[i]!;
      if (w.startsWith(":")) {
        if (!parts[i]) ok = false;
        else args[w.slice(1)] = parts[i]!;
      } else if (w === parts[i]) literals++;
      else ok = false;
      if (!ok) break;
    }
    if (ok && (!best || literals > best.literals)) best = { screen: s, literals, args };
  }
  return best ? { screenId: best.screen.id, args: best.args } : null;
}
