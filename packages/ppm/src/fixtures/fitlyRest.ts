import type { Project } from "../schema";
import { fitlyFlow } from "./fitlyFlow";

/**
 * Fitly with a REST data source: a `members` list on the Stats tab read from a public JSON API, a line
 * that counts the rows, and a Reload button (fetch with a success and an error follow-up).
 */
export const fitlyRest: Project = (() => {
  const d: Project = structuredClone(fitlyFlow);
  d.state.push({ name: "lastFetch", type: "string", initial: "never" });
  d.dataSources = [
    {
      id: "ds_members",
      name: "members",
      baseUrl: "https://jsonplaceholder.typicode.com",
      path: "/users",
      method: "GET",
      headers: { Accept: "application/json", "X-Api-Key": "{{MEMBERS_KEY}}" },
      itemsPath: "",
      fields: [
        { name: "id", type: "number" },
        { name: "name", type: "string" },
        { name: "email", type: "string" },
      ],
      sample: [
        { id: 1, name: "Leanne Graham", email: "leanne@example.com" },
        { id: 2, name: "Ervin Howell", email: "ervin@example.com" },
      ],
    },
  ];
  d.screens
    .find((s) => s.id === "scr_stats")!
    .root.children.push(
      {
        id: "nd_stats_count",
        type: "Text",
        name: "MemberCount",
        props: {
          size: 14,
          // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
          text: "=`${$data.members.count} members, last fetch ${$state.lastFetch}`",
        },
        events: {},
        children: [],
      },
      {
        id: "nd_stats_reload",
        type: "Button",
        name: "Reload",
        props: { variant: "outlined", label: "Reload" },
        events: {
          onClick: [
            {
              type: "fetch",
              source: "members",
              onSuccess: [{ type: "setState", variable: "lastFetch", value: "`ok`" }],
              onError: [{ type: "setState", variable: "lastFetch", value: "`failed`" }],
            },
          ],
        },
        children: [],
      },
      {
        id: "nd_stats_list",
        type: "List",
        name: "Members",
        props: { gap: 8, source: "members" },
        events: {},
        children: [
          {
            id: "nd_stats_row",
            type: "Text",
            name: "MemberRow",
            props: {
              size: 16,
              // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
              text: "=`${$item.name} · ${$item.email}`",
            },
            events: {},
            children: [],
          },
        ],
      },
    );
  return d;
})();
