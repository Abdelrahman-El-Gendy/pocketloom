import type { Project } from "../schema";
import { fitly } from "./fitly";

/** Fitly plus state: a greeting bound to variables and a button that counts workouts. */
export const fitlyStateful: Project = (() => {
  const d: Project = structuredClone(fitly);
  d.state = [
    { name: "name", type: "string", initial: "Ana" },
    { name: "count", type: "number", initial: 0 },
    { name: "done", type: "boolean", initial: false },
  ];
  const home = d.screens[0]!.root.children;
  home.find((n) => n.id === "nd_home_t")!.props.text =
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
    "=`Hi ${$state.name}! Workouts: ${$state.count}`";
  const btn = home.find((n) => n.id === "nd_home_b")!;
  btn.events.onClick = [
    { type: "setState", variable: "count", value: "$state.count + 1" },
    { type: "setState", variable: "done", value: "$state.count + 1 >= 3" },
    ...(btn.events.onClick ?? []),
  ];
  return d;
})();
