/**
 * Joins the per-package coverage reports into `coverage/lcov.info` at the repository root, with file paths
 * relative to it, which is what SonarCloud expects. Run `pnpm test:coverage` first.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prefixLcov } from "./lcov";

const root = process.cwd();
const parts: string[] = [];
for (const group of ["packages", "apps"]) {
  for (const name of readdirSync(join(root, group), { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const report = join(root, group, name.name, "coverage", "lcov.info");
    if (existsSync(report))
      parts.push(prefixLcov(readFileSync(report, "utf8"), `${group}/${name.name}`));
  }
}
mkdirSync(join(root, "coverage"), { recursive: true });
writeFileSync(join(root, "coverage", "lcov.info"), parts.join("\n"));
console.log(`merged ${parts.length} coverage reports into coverage/lcov.info`);
