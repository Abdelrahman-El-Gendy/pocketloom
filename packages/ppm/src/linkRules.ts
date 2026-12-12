// Validation for deep-link schemes and hosts. Kept apart from links.ts so the schema can use it without a cycle.

/** Schemes an app must never claim: they belong to the browser, the OS or script execution. */
const BLOCKED_SCHEMES = new Set([
  "http",
  "https",
  "file",
  "ftp",
  "ws",
  "wss",
  "javascript",
  "data",
  "blob",
  "about",
  "intent",
  "content",
  "tel",
  "sms",
  "mailto",
  "mms",
  "smsto",
  "market",
  "geo",
  "sip",
  "sips",
  "android-app",
  "ftps",
  "sftp",
  "view-source",
  "chrome",
  "resource",
  "ms-settings",
]);

const SCHEME = /^[a-z][a-z0-9+.-]{1,31}$/;
const HOST = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** Why a link scheme can't be used, or null. Lowercase letters, digits and `+ - .`, starting with a letter. */
export function schemeProblem(scheme: string): string | null {
  if (!SCHEME.test(scheme))
    return "A scheme is 2 to 32 lowercase letters, digits, + - or ., starting with a letter";
  if (BLOCKED_SCHEMES.has(scheme)) return `"${scheme}" is reserved by the system`;
  return null;
}

/** Why a link host can't be used, or null. Hosts are written into the Android manifest, so keep them plain. */
export function hostProblem(host: string): string | null {
  return host.length <= 253 && HOST.test(host)
    ? null
    : "A host is lowercase letters, digits, - and . (for example open or links.example.com)";
}

/** Host used in the link a screen shows when none is configured. Any host matches an empty list. */
export const DEFAULT_LINK_HOST = "open";

/** A valid link scheme derived from an app name (`Fitly` gives `fitly`); falls back to `app` when nothing usable is left. */
export function suggestScheme(name: string): string {
  let s = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s && !/^[a-z]/.test(s)) s = `app${s}`;
  s = s.slice(0, 32);
  return schemeProblem(s)
    ? schemeProblem(`${s}app`.slice(0, 32))
      ? "app"
      : `${s}app`.slice(0, 32)
    : s;
}
