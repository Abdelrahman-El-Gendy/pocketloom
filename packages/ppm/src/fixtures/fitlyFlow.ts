import type { Project } from "../schema";
import { fitlyStateful } from "./fitlyStateful";

/** Fitly with tab navigation and a detail screen that takes a route parameter (`/workout/:id`). */
export const fitlyFlow: Project = (() => {
  const d: Project = structuredClone(fitlyStateful);
  d.screens.push({
    id: "scr_detail",
    name: "Workout detail",
    route: "/workout/:id",
    root: {
      id: "nd_detail_root",
      type: "Column",
      name: "DetailRoot",
      props: {},
      events: {},
      children: [
        {
          id: "nd_detail_t",
          type: "Text",
          name: "DetailTitle",
          props: {
            // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
            text: "=`Workout #${$route.id}`",
          },
          events: {},
          children: [],
        },
        {
          id: "nd_detail_back",
          type: "Button",
          name: "Back",
          props: { label: "Back" },
          events: { onClick: [{ type: "goBack" }] },
          children: [],
        },
      ],
    },
  });
  // The Start workout button opens the detail screen for the next workout number.
  const btn = d.screens[0]!.root.children.find((n) => n.id === "nd_home_b")!;
  btn.events.onClick = (btn.events.onClick ?? []).map((a) =>
    a.type === "navigate"
      ? // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
        { type: "navigate" as const, to: "scr_detail", args: { id: "`${$state.count}`" } }
      : a,
  );
  d.navigation = {
    ...d.navigation,
    type: "tabs",
    tabs: [
      { screenId: "scr_home", label: "Home", icon: "home" },
      { screenId: "scr_stats", label: "Stats", icon: "chart" },
      { screenId: "scr_profile", label: "Profile", icon: "person" },
    ],
  };
  return d;
})();
