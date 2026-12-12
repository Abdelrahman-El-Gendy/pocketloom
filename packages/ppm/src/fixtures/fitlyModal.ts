import type { Project } from "../schema";
import { fitlyFlow } from "./fitlyFlow";

/** The tabbed flow fixture plus a Filters screen that opens as a modal sheet from Home. */
export const fitlyModal: Project = (() => {
  const d: Project = structuredClone(fitlyFlow);
  d.screens.push({
    id: "scr_filters",
    name: "Filters",
    route: "/filters",
    presentation: "modal",
    root: {
      id: "nd_filters_root",
      type: "Column",
      name: "FiltersRoot",
      props: { gap: 12, padding: 16 },
      events: {},
      children: [
        {
          id: "nd_filters_title",
          type: "Text",
          name: "FiltersTitle",
          props: { text: "Filters", size: 22 },
          events: {},
          children: [],
        },
        {
          id: "nd_filters_done",
          type: "Button",
          name: "Done",
          props: { label: "Done" },
          events: { onClick: [{ type: "goBack" }] },
          children: [],
        },
      ],
    },
  });
  d.screens
    .find((s) => s.id === "scr_home")!
    .root.children.push({
      id: "nd_home_filters",
      type: "Button",
      name: "OpenFilters",
      props: { label: "Filters", variant: "outlined" },
      events: { onClick: [{ type: "navigate", to: "scr_filters" }] },
      children: [],
    });
  return d;
})();
