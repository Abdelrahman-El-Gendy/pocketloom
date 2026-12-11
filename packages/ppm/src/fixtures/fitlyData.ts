import type { Project } from "../schema";
import { fitlyFlow } from "./fitlyFlow";

/** Fitly with mock data: a `workouts` collection listed on the Stats tab; tapping a row opens its detail. */
export const fitlyData: Project = (() => {
  const d: Project = structuredClone(fitlyFlow);
  d.collections = [
    {
      id: "col_workouts",
      name: "workouts",
      fields: [
        { name: "id", type: "number" },
        { name: "title", type: "string" },
        { name: "minutes", type: "number" },
        { name: "done", type: "boolean" },
      ],
      rows: [
        { id: 1, title: "Upper body", minutes: 45, done: true },
        { id: 2, title: "Lower body", minutes: 50, done: true },
        { id: 3, title: "Core and mobility", minutes: 20, done: false },
        { id: 4, title: "Easy run", minutes: 30, done: false },
      ],
    },
  ];
  d.screens
    .find((s) => s.id === "scr_stats")!
    .root.children.push({
      id: "nd_stats_list",
      type: "List",
      name: "Workouts",
      props: { gap: 8, source: "workouts" },
      events: {},
      children: [
        {
          id: "nd_stats_row",
          type: "Button",
          name: "WorkoutRow",
          props: {
            variant: "outlined",
            // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
            label: "=`${$item.title} · ${$item.minutes} min`",
          },
          events: {
            onClick: [
              {
                type: "navigate",
                to: "scr_detail",
                // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
                args: { id: "`${$item.id}`" },
              },
            ],
          },
          children: [],
        },
      ],
    });
  return d;
})();
