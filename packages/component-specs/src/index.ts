import type { NodeType } from "@pocketloom/ppm";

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
  List: mk({
    type: "List",
    label: "List",
    container: true,
    props: [{ key: "gap", label: "Gap", control: "number", default: 8 }],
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
