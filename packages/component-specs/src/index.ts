import { type NodeType, newId, type PpmNode, type PropValue } from "@pocketloom/ppm";

export type ControlType = "text" | "number" | "boolean" | "color" | "select";
export interface PropSpec {
  key: string;
  label: string;
  control: ControlType;
  default?: string | number | boolean;
  options?: string[];
}
export interface ComponentSpec {
  type: NodeType;
  label: string;
  container: boolean;
  props: PropSpec[];
  events: string[];
  a11y: { role: string; labelProp?: string };
  /** Compose emitter: returns a call head and whether it takes a trailing content lambda. */
  compose: { fn: string; imports: string[] };
}

const spacing: PropSpec = { key: "padding", label: "Padding", control: "number", default: 0 };
const mk = (s: ComponentSpec): ComponentSpec => s;

export const specs: Record<NodeType, ComponentSpec> = {
  Column: mk({
    type: "Column",
    label: "Column",
    container: true,
    props: [spacing, { key: "gap", label: "Gap", control: "number", default: 8 }],
    events: [],
    a11y: { role: "group" },
    compose: { fn: "Column", imports: ["androidx.compose.foundation.layout.Column"] },
  }),
  Row: mk({
    type: "Row",
    label: "Row",
    container: true,
    props: [spacing, { key: "gap", label: "Gap", control: "number", default: 8 }],
    events: [],
    a11y: { role: "group" },
    compose: { fn: "Row", imports: ["androidx.compose.foundation.layout.Row"] },
  }),
  Box: mk({
    type: "Box",
    label: "Box",
    container: true,
    props: [spacing],
    events: [],
    a11y: { role: "group" },
    compose: { fn: "Box", imports: ["androidx.compose.foundation.layout.Box"] },
  }),
  Text: mk({
    type: "Text",
    label: "Text",
    container: false,
    props: [
      { key: "text", label: "Text", control: "text", default: "Text" },
      { key: "size", label: "Size", control: "number", default: 16 },
    ],
    events: [],
    a11y: { role: "text", labelProp: "text" },
    compose: { fn: "Text", imports: ["androidx.compose.material3.Text"] },
  }),
  Image: mk({
    type: "Image",
    label: "Image",
    container: false,
    props: [
      { key: "src", label: "Source", control: "text" },
      { key: "alt", label: "Alt text", control: "text" },
    ],
    events: [],
    a11y: { role: "image", labelProp: "alt" },
    compose: { fn: "Image", imports: [] },
  }),
  Icon: mk({
    type: "Icon",
    label: "Icon",
    container: false,
    props: [{ key: "name", label: "Icon", control: "text", default: "star" }],
    events: [],
    a11y: { role: "image", labelProp: "name" },
    compose: { fn: "Icon", imports: [] },
  }),
  Button: mk({
    type: "Button",
    label: "Button",
    container: false,
    props: [
      { key: "label", label: "Label", control: "text", default: "Button" },
      {
        key: "variant",
        label: "Variant",
        control: "select",
        options: ["filled", "outlined", "text"],
        default: "filled",
      },
      // Inside a Form: runs the form's submit actions and stays disabled until every field is valid.
      { key: "submit", label: "Submits the form", control: "boolean" },
    ],
    events: ["onClick"],
    a11y: { role: "button", labelProp: "label" },
    compose: { fn: "Button", imports: ["androidx.compose.material3.Button"] },
  }),
  TextField: mk({
    type: "TextField",
    label: "Text field",
    container: false,
    props: [
      { key: "placeholder", label: "Placeholder", control: "text" },
      { key: "value", label: "Value", control: "text", default: "" },
      // Inside a Form: the name the value is read by, `$form.<form>.<field>`. Blank = not part of the form.
      { key: "field", label: "Field name", control: "text" },
      {
        key: "keyboard",
        label: "Keyboard",
        control: "select",
        options: ["text", "email", "number", "password"],
        default: "text",
      },
      // Validators. A blank limit is off; the first failing one shows its text under the field.
      { key: "required", label: "Required", control: "boolean" },
      { key: "email", label: "Must be an email", control: "boolean" },
      { key: "minLength", label: "Min length", control: "text" },
      { key: "maxLength", label: "Max length", control: "text" },
      { key: "min", label: "Min number", control: "text" },
      { key: "max", label: "Max number", control: "text" },
      { key: "pattern", label: "Pattern (whole value)", control: "text" },
      { key: "message", label: "Error text", control: "text" },
      // Cross-field rule: an expression, true when valid, e.g. $form.signup.password == $form.signup.confirm
      { key: "rule", label: "Rule", control: "text" },
      { key: "ruleMessage", label: "Rule error text", control: "text" },
    ],
    events: ["onChange"],
    a11y: { role: "textbox", labelProp: "placeholder" },
    compose: { fn: "OutlinedTextField", imports: ["androidx.compose.material3.OutlinedTextField"] },
  }),
  Card: mk({
    type: "Card",
    label: "Card",
    container: true,
    props: [spacing],
    events: ["onClick"],
    a11y: { role: "group" },
    compose: { fn: "Card", imports: ["androidx.compose.material3.Card"] },
  }),
  Form: mk({
    type: "Form",
    label: "Form",
    container: true,
    props: [
      spacing,
      { key: "gap", label: "Gap", control: "number", default: 8 },
      // Names the form's values: `$form.<key>.<field>`, `$form.<key>.valid`. Unique in the project.
      { key: "key", label: "Form name", control: "text" },
    ],
    events: ["onSubmit"],
    a11y: { role: "form" },
    compose: { fn: "Column", imports: ["androidx.compose.foundation.layout.Column"] },
  }),
  List: mk({
    type: "List",
    label: "List",
    container: true,
    props: [
      { key: "gap", label: "Gap", control: "number", default: 8 },
      // Name of a collection (mock data). Empty: the children render once, as a plain stack.
      { key: "source", label: "Data source", control: "text", default: "" },
    ],
    events: [],
    a11y: { role: "list" },
    compose: { fn: "LazyColumn", imports: ["androidx.compose.foundation.lazy.LazyColumn"] },
  }),
  TopAppBar: mk({
    type: "TopAppBar",
    label: "Top app bar",
    container: false,
    props: [{ key: "title", label: "Title", control: "text", default: "Title" }],
    events: [],
    a11y: { role: "header", labelProp: "title" },
    compose: { fn: "TopAppBar", imports: ["androidx.compose.material3.TopAppBar"] },
  }),
  BottomNav: mk({
    type: "BottomNav",
    label: "Bottom navigation",
    container: false,
    props: [],
    events: [],
    a11y: { role: "navigation" },
    compose: { fn: "NavigationBar", imports: ["androidx.compose.material3.NavigationBar"] },
  }),
  Switch: mk({
    type: "Switch",
    label: "Switch",
    container: false,
    props: [{ key: "checked", label: "Checked", control: "boolean", default: false }],
    events: ["onChange"],
    a11y: { role: "switch" },
    compose: { fn: "Switch", imports: ["androidx.compose.material3.Switch"] },
  }),
  Spacer: mk({
    type: "Spacer",
    label: "Spacer",
    container: false,
    props: [{ key: "size", label: "Size", control: "number", default: 8 }],
    events: [],
    a11y: { role: "none" },
    compose: { fn: "Spacer", imports: ["androidx.compose.foundation.layout.Spacer"] },
  }),
  Divider: mk({
    type: "Divider",
    label: "Divider",
    container: false,
    props: [],
    events: [],
    a11y: { role: "separator" },
    compose: { fn: "HorizontalDivider", imports: ["androidx.compose.material3.HorizontalDivider"] },
  }),
};

export const specList = Object.values(specs);
export const getSpec = (t: NodeType): ComponentSpec => specs[t];

/** Palette sections, in display order. Every node type appears exactly once. */
export const paletteGroups: { title: string; types: NodeType[] }[] = [
  { title: "Layout", types: ["Column", "Row", "Box", "Spacer", "Divider"] },
  { title: "Content", types: ["Text", "Image", "Icon"] },
  { title: "Inputs", types: ["Button", "TextField", "Switch"] },
  { title: "Containers", types: ["Card", "List", "Form"] },
  { title: "Navigation", types: ["TopAppBar", "BottomNav"] },
];

/** A fresh node of `type` with the spec's default props and a name unique among `usedNames`. */
export function createNode(type: NodeType, usedNames: ReadonlySet<string> = new Set()): PpmNode {
  const spec = getSpec(type);
  const base: string = type;
  let name = base;
  for (let i = 2; usedNames.has(name); i++) name = `${base}${i}`;
  const props: Record<string, PropValue> = {};
  for (const p of spec.props) if (p.default !== undefined) props[p.key] = p.default;
  return { id: newId("nd"), type, name, props, events: {}, children: [] };
}
