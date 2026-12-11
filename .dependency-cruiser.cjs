/** Enforces the package dependency rules from docs/architecture.md. */
// Workspace imports are matched by package name (dependency-cruiser leaves them unresolved under pnpm).
const only = (name, allowed) => ({
  name: `${name}-allowed-deps`,
  comment: `${name} may only depend on: ${allowed.join(", ") || "nothing"}`,
  severity: "error",
  from: { path: `^packages/${name}/src` },
  to: {
    path: "^@pocketloom/",
    pathNot: [`^@pocketloom/(${[name, ...allowed].join("|")})$`],
  },
});
const noReact = (name) => ({
  name: `${name}-no-react`,
  comment: "pure packages must not import React, Radix or the DOM layer",
  severity: "error",
  from: { path: `^packages/${name}/src` },
  to: { path: "^(react|react-dom|react-dom/.*|@radix-ui/.*|@pocketloom/(renderer-web|ui))$" },
});

module.exports = {
  forbidden: [
    only("ppm", []),
    only("expression", []),
    only("ppm-commands", ["ppm"]),
    only("flow-lint", ["ppm", "expression"]),
    only("simulator", ["ppm", "expression"]),
    only("component-specs", ["ppm"]),
    only("codegen-core", ["ppm", "component-specs"]),
    only("codegen-compose", ["ppm", "component-specs", "codegen-core", "expression"]),
    only("renderer-web", ["ppm", "component-specs", "tokens", "expression"]),
    only("ui", ["tokens"]),
    {
      name: "packages-never-import-apps",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    ...[
      "ppm",
      "ppm-commands",
      "flow-lint",
      "simulator",
      "expression",
      "component-specs",
      "codegen-core",
      "codegen-compose",
    ].map(noReact),
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(\\.test\\.tsx?$|/test/|/e2e/|\\.d\\.ts$)" },
    tsPreCompilationDeps: true,
    // TypeScript 7 lacks the compiler API dependency-cruiser needs, so parse with swc instead.
    parser: "swc",
  },
};
