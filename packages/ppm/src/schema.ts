import { z } from "zod";
import { hostProblem, schemeProblem } from "./linkRules";

export const SCHEMA_VERSION = 1 as const;

const id = z.string().min(1);
export const PropValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type PropValue = z.infer<typeof PropValue>;

const BaseAction = [
  z.object({
    type: z.literal("navigate"),
    to: id,
    /** Values for the target route's `:params`, as expressions; read there as `$route.<name>`. */
    args: z.record(z.string(), z.string()).optional(),
  }),
  z.object({ type: z.literal("goBack") }),
  z.object({ type: z.literal("setState"), variable: z.string(), value: z.string() }),
  z.object({ type: z.literal("requestPermission"), capability: z.string() }),
] as const;
/** What a `fetch` may run afterwards: any action except another fetch (no chains yet). */
const FollowUp = z.discriminatedUnion("type", BaseAction);

export const Action = z.discriminatedUnion("type", [
  ...BaseAction,
  /** Calls the REST data source named `source`, then runs `onSuccess` or `onError`. */
  z.object({
    type: z.literal("fetch"),
    source: z.string(),
    /** Key of a `Form` whose field values are sent as the JSON body (POST sources only). */
    form: z.string().optional(),
    onSuccess: z.array(FollowUp).optional(),
    onError: z.array(FollowUp).optional(),
  }),
]);
export type Action = z.infer<typeof Action>;

export const NodeType = z.enum([
  "Column",
  "Row",
  "Box",
  "Text",
  "Image",
  "Icon",
  "Button",
  "TextField",
  "Card",
  "List",
  "Form",
  "TopAppBar",
  "BottomNav",
  "Switch",
  "Spacer",
  "Divider",
]);
export type NodeType = z.infer<typeof NodeType>;

export interface PpmNode {
  id: string;
  type: NodeType;
  name: string;
  props: Record<string, PropValue>;
  events: Record<string, Action[]>;
  children: PpmNode[];
}
export const PpmNodeSchema: z.ZodType<PpmNode> = z.lazy(() =>
  z.object({
    id,
    type: NodeType,
    name: z.string().min(1),
    props: z.record(z.string(), PropValue),
    events: z.record(z.string(), z.array(Action)),
    children: z.array(PpmNodeSchema),
  }),
);

/**
 * A condition on arriving at a screen. When `when` (an expression such as `$state.signedIn`) is false,
 * arrival is redirected to `redirectTo`, which carries no route parameters. Checked on arrival only.
 */
export const Guard = z.object({ when: z.string().min(1), redirectTo: id });
export type Guard = z.infer<typeof Guard>;

export const Screen = z.object({
  id,
  name: z.string().min(1),
  route: z.string().startsWith("/"),
  /** `modal` opens as a sheet over the screen beneath it and Back dismisses it; absent or `push` fills the window. */
  presentation: z.enum(["push", "modal"]).optional(),
  guard: Guard.optional(),
  root: PpmNodeSchema,
});
export type Screen = z.infer<typeof Screen>;

export const Edge = z.object({ id, from: id, to: id, trigger: z.string().optional() });
export type Edge = z.infer<typeof Edge>;

/**
 * Custom-scheme deep links: `scheme://host/route` opens the screen whose route matches. An empty `hosts`
 * accepts any host. The scheme and hosts end up in the Android manifest and iOS plist, so they are validated here.
 */
export const Links = z.object({
  scheme: z.string().superRefine((v, ctx) => {
    const p = schemeProblem(v);
    if (p) ctx.addIssue({ code: "custom", message: p });
  }),
  hosts: z
    .array(
      z.string().superRefine((v, ctx) => {
        const p = hostProblem(v);
        if (p) ctx.addIssue({ code: "custom", message: p });
      }),
    )
    .max(10)
    .default([]),
});
export type Links = z.infer<typeof Links>;

export const Navigation = z.object({
  /** `tabs` and `drawer` both show the `tabs` list as their destinations: a bottom bar, or a side menu. */
  type: z.enum(["stack", "tabs", "drawer"]),
  startScreen: id,
  edges: z.array(Edge),
  tabs: z
    .array(z.object({ screenId: id, label: z.string().optional(), icon: z.string().optional() }))
    .default([]),
  links: Links.optional(),
});

export const Capability = z.object({
  id: z.enum(["camera", "location", "push", "notifications", "biometrics"]),
  enabled: z.boolean(),
  reason: z.string().optional(),
});
export type Capability = z.infer<typeof Capability>;

export const Theme = z.object({
  platformStyle: z.enum(["material", "cupertino", "neutral"]),
  tokens: z.record(z.string(), z.string()),
});

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const CollectionField = z.object({
  name: z.string().regex(IDENT),
  type: z.enum(["string", "number", "boolean"]),
});
export type CollectionField = z.infer<typeof CollectionField>;
/** A named table of sample rows. A `List` with `source` set to its name renders one item per row. */
export const Collection = z.object({
  id,
  name: z.string().regex(IDENT),
  fields: z.array(CollectionField),
  rows: z.array(z.record(z.string(), PropValue)),
});
export type Collection = z.infer<typeof Collection>;

/** HTTP header names that carry credentials: never stored in a document, never emitted. */
export const SECRET_HEADER =
  /(authorization|cookie|api[-_]?key|token|secret|passw|credential|private|session|bearer|auth)/i;
/^(authorization|proxy-authorization|cookie|x-api-key|api-key|apikey|x-auth-token|x-access-token)$/i;

/**
 * A REST endpoint. `baseUrl` + `path` is requested with `method`; `itemsPath` (dot path, empty = the
 * response itself) locates the array of rows and `fields` says which keys of each row are read.
 * `sample` is what the editor shows: the editor never touches the network.
 */
export const DataSource = z.object({
  id,
  name: z.string().regex(IDENT),
  baseUrl: z.string(),
  path: z.string().default(""),
  method: z.enum(["GET", "POST"]).default("GET"),
  headers: z.record(z.string(), z.string()).default({}),
  itemsPath: z.string().default(""),
  fields: z.array(CollectionField).default([]),
  sample: z.array(z.record(z.string(), PropValue)).default([]),
});
export type DataSource = z.infer<typeof DataSource>;

export const Project = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id,
  name: z.string().min(1),
  appId: z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/),
  theme: Theme,
  state: z.array(
    z.object({
      name: z.string(),
      type: z.enum(["string", "number", "boolean"]),
      initial: PropValue,
    }),
  ),
  screens: z.array(Screen),
  navigation: Navigation,
  capabilities: z.array(Capability),
  /** REST data sources. A `List` whose `source` names one shows its `sample` rows in the editor. */
  dataSources: z.array(DataSource).default([]),
  /** Mock data sets for lists. Older documents have none. */
  collections: z.array(Collection).default([]),
});
export type Project = z.infer<typeof Project>;

export const projectJsonSchema = (): unknown => z.toJSONSchema(Project, { unrepresentable: "any" });
