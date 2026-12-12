/** Rewrites the `SF:` (source file) lines of an LCOV report so paths are relative to the repository root. */
export function prefixLcov(report: string, dir: string): string {
  const base = dir.replace(/\/+$/, "");
  return report.replace(/^SF:(.+)$/gm, (_m, file: string) =>
    file.startsWith("/") ? `SF:${file}` : `SF:${base}/${file.replace(/^\.\//, "")}`,
  );
}
