import type { Project } from "../schema";
import { fitlyFlow } from "./fitlyFlow";

/**
 * The tabbed flow fixture where Profile needs `signedIn`. Without it, arriving at Profile (from the tab
 * bar or a button) lands on a Sign in screen whose button sets the flag and goes to Profile.
 */
export const fitlyGuard: Project = (() => {
  const d: Project = structuredClone(fitlyFlow);
  d.state.push({ name: "signedIn", type: "boolean", initial: false });
  d.screens.push({
    id: "scr_signin",
    name: "Sign in",
    route: "/sign-in",
    root: {
      id: "nd_signin_root",
      type: "Column",
      name: "SignInRoot",
      props: { gap: 12, padding: 16 },
      events: {},
      children: [
        {
          id: "nd_signin_title",
          type: "Text",
          name: "SignInTitle",
          props: { text: "Please sign in", size: 22 },
          events: {},
          children: [],
        },
        {
          id: "nd_signin_btn",
          type: "Button",
          name: "SignInButton",
          props: { label: "Sign in" },
          events: {
            onClick: [
              { type: "setState", variable: "signedIn", value: "true" },
              { type: "navigate", to: "scr_profile" },
            ],
          },
          children: [],
        },
      ],
    },
  });
  d.screens.find((s) => s.id === "scr_profile")!.guard = {
    when: "$state.signedIn",
    redirectTo: "scr_signin",
  };
  return d;
})();
