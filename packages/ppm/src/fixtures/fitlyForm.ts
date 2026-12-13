import type { PpmNode, Project } from "../schema";
import { fitlyRest } from "./fitlyRest";

const field = (id: string, name: string, props: PpmNode["props"]): PpmNode => ({
  id,
  type: "TextField",
  name,
  props,
  events: {},
  children: [],
});

/**
 * Fitly with a signup form on the Profile screen: email, password and a confirmation that must match,
 * a submit button that stays disabled until all three are valid, and a POST data source that receives
 * the fields as its JSON body. Builds on `fitlyRest` (it reuses its `lastFetch` variable).
 */
export const fitlyForm: Project = (() => {
  const d: Project = structuredClone(fitlyRest);
  d.dataSources.push({
    id: "ds_signup",
    name: "signup",
    baseUrl: "https://jsonplaceholder.typicode.com",
    path: "/users",
    method: "POST",
    headers: { Accept: "application/json" },
    itemsPath: "",
    fields: [{ name: "id", type: "number" }],
    sample: [{ id: 11 }],
  });
  d.screens
    .find((s) => s.id === "scr_profile")!
    .root.children.push({
      id: "nd_signup",
      type: "Form",
      name: "SignupForm",
      props: { key: "signup", gap: 8 },
      events: {
        onSubmit: [
          {
            type: "fetch",
            source: "signup",
            form: "signup",
            onSuccess: [{ type: "setState", variable: "lastFetch", value: "`signed up`" }],
            onError: [{ type: "setState", variable: "lastFetch", value: "`signup failed`" }],
          },
        ],
      },
      children: [
        field("nd_signup_email", "Email", {
          placeholder: "Email",
          value: "",
          field: "email",
          keyboard: "email",
          required: true,
          email: true,
        }),
        field("nd_signup_password", "Password", {
          placeholder: "Password",
          value: "",
          field: "password",
          keyboard: "password",
          required: true,
          minLength: "8",
        }),
        field("nd_signup_confirm", "Confirm", {
          placeholder: "Repeat password",
          value: "",
          field: "confirm",
          keyboard: "password",
          required: true,
          rule: "$form.signup.confirm == $form.signup.password",
          ruleMessage: "Passwords do not match",
        }),
        {
          id: "nd_signup_submit",
          type: "Button",
          name: "SignUp",
          props: { label: "Sign up", variant: "filled", submit: true },
          events: {},
          children: [],
        },
        {
          id: "nd_signup_status",
          type: "Text",
          name: "SignupStatus",
          props: {
            size: 14,
            // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
            text: "=`Status: ${$state.lastFetch}`",
          },
          events: {},
          children: [],
        },
      ],
    });
  return d;
})();
