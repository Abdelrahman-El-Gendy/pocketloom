import { fitly } from "./fixtures/fitly";
import { fitlyFlow } from "./fixtures/fitlyFlow";
import { fitlyStateful } from "./fixtures/fitlyStateful";
import { newId } from "./ids";
import { type Project, Project as ProjectSchema } from "./schema";
import { THEME_PRESETS } from "./theme";

export const APP_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

/** Why a bundle id is not acceptable, or null when it is. Messages are shown inline in the wizard. */
export function appIdProblem(value: string): string | null {
  if (!value) return "Enter a bundle ID, for example com.studio.myapp.";
  if (!value.includes("."))
    return "Use reverse-domain form with at least two parts: com.studio.myapp.";
  if (/[A-Z]/.test(value)) return "Use lowercase letters only.";
  if (/(^|\.)\d/.test(value)) return "Each part must start with a letter.";
  if (/\.\./.test(value) || value.endsWith(".")) return "Remove the empty part between dots.";
  if (!APP_ID.test(value)) return "Use letters, digits and underscores, separated by dots.";
  return null;
}

/** "Bento Eats!" with domain "studio" becomes com.studio.bentoeats. */
export function suggestAppId(name: string, domain = "example"): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "")
    .replace(/^\d+/, "");
  return `com.${domain.replace(/[^a-z0-9]/g, "") || "example"}.${slug || "app"}`;
}

export type TemplateId = "blank" | "fitly" | "fitly-state" | "fitly-flow";
export const TEMPLATES: {
  id: TemplateId;
  label: string;
  blurb: string;
  screens: number;
  capabilities: string[];
}[] = [
  { id: "blank", label: "Blank", blurb: "One empty screen.", screens: 1, capabilities: [] },
  {
    id: "fitly",
    label: "Fitly: basics",
    blurb: "Home and workout screens with a button.",
    screens: fitly.screens.length,
    capabilities: [],
  },
  {
    id: "fitly-state",
    label: "Fitly: state and actions",
    blurb: "Variables, bindings and a counter that reacts to taps.",
    screens: fitlyStateful.screens.length,
    capabilities: fitlyStateful.capabilities.filter((c) => c.enabled).map((c) => c.id),
  },
  {
    id: "fitly-flow",
    label: "Fitly: tabs and route params",
    blurb: "Tab bar, a detail screen with a route parameter, camera permission.",
    screens: fitlyFlow.screens.length,
    capabilities: fitlyFlow.capabilities.filter((c) => c.enabled).map((c) => c.id),
  },
];

export type ThemeChoice =
  | { kind: "material" }
  | { kind: "cupertino" }
  | { kind: "custom"; primary: string };

const blank = (name: string): Project => {
  const scr = newId("scr");
  return {
    schemaVersion: 1,
    id: newId("nav").replace("nav_", "prj_"),
    name,
    appId: "com.example.app",
    theme: { platformStyle: "material", tokens: {} },
    state: [],
    screens: [
      {
        id: scr,
        name: "Home",
        route: "/home",
        root: {
          id: newId("nd"),
          type: "Column",
          name: "HomeRoot",
          props: {},
          events: {},
          children: [],
        },
      },
    ],
    navigation: { type: "stack", startScreen: scr, edges: [], tabs: [] },
    capabilities: [],
    dataSources: [],
    collections: [],
  };
};

export function themeFor(choice: ThemeChoice): Project["theme"] {
  const base = THEME_PRESETS.fitly?.tokens ?? {};
  if (choice.kind === "cupertino")
    return {
      platformStyle: "cupertino",
      tokens: {
        ...base,
        primary: "#007AFF",
        onPrimary: "#FFFFFF",
        radius: "10",
        "dark.primary": "#0A84FF",
      },
    };
  if (choice.kind === "custom")
    return { platformStyle: "neutral", tokens: { ...base, primary: choice.primary, radius: "8" } };
  return { platformStyle: "material", tokens: { ...base, primary: "#4F46E5", radius: "12" } };
}

export interface NewProjectInput {
  name: string;
  appId: string;
  template: TemplateId;
  theme: ThemeChoice;
}

/** A new, schema-valid document with fresh ids. Throws if the name or bundle id is invalid. */
export function newProject(input: NewProjectInput): Project {
  const name = input.name.trim();
  if (!name) throw new Error("name required");
  const problem = appIdProblem(input.appId);
  if (problem) throw new Error(problem);
  const source =
    input.template === "fitly"
      ? fitly
      : input.template === "fitly-state"
        ? fitlyStateful
        : input.template === "fitly-flow"
          ? fitlyFlow
          : blank(name);
  const doc: Project = {
    ...structuredClone(source),
    name,
    appId: input.appId,
    theme: themeFor(input.theme),
  };
  return ProjectSchema.parse(doc);
}
