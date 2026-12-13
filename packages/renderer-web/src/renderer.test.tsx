import { fitly, fitlyForm, fitlyRest, fitlyStateful } from "@pocketloom/ppm";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScreenView } from "./index";

it("renders the Home screen with text and button", () => {
  render(<ScreenView screen={fitly.screens[0]!} doc={fitly} ctx={{}} />);
  expect(screen.getByText("Welcome back!")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Start workout" })).toBeInTheDocument();
});
it("injects theme tokens as CSS variables", () => {
  const { container } = render(<ScreenView screen={fitly.screens[0]!} doc={fitly} ctx={{}} />);
  expect(container.innerHTML).toContain("--ppm-primary");
});
it("calls onSelect", () => {
  let id = "";
  render(<ScreenView screen={fitly.screens[0]!} doc={fitly} ctx={{ onSelect: (i) => (id = i) }} />);
  screen.getByText("Welcome back!").click();
  expect(id).toBe("nd_home_t");
});

it("isolates the user's app from editor chrome colour and font (Layer B)", () => {
  const { container } = render(<ScreenView screen={fitly.screens[0]!} doc={fitly} ctx={{}} />);
  const root = container.querySelector("[data-node-id]")!.parentElement as HTMLElement;
  expect(root.style.color).toContain("--ppm-on-background");
  expect(root.style.fontFamily).toContain("system-ui");
});

it("renders the dark half of the theme in dark mode, using theme colours for buttons", () => {
  const doc = structuredClone(fitly);
  doc.theme.tokens = {
    primary: "#112233",
    "dark.primary": "#AABBCC",
    "dark.background": "#010203",
  };
  const screen = doc.screens[0]!;
  const bgOf = (mode: "light" | "dark") => {
    const { container, unmount } = render(<ScreenView screen={screen} doc={doc} ctx={{ mode }} />);
    const root = container.querySelector("[data-node-id]")!.parentElement as HTMLElement;
    const out = {
      primary: root.style.getPropertyValue("--ppm-primary"),
      background: root.style.getPropertyValue("--ppm-background"),
    };
    unmount();
    return out;
  };
  expect(bgOf("light").primary).toBe("#112233");
  expect(bgOf("dark")).toEqual({ primary: "#AABBCC", background: "#010203" });
});

it("shows bound text for the initial state and falls back to the raw source on errors", () => {
  const doc = structuredClone(fitlyStateful);
  const screen = doc.screens[0]!;
  const { container, rerender } = render(<ScreenView screen={screen} doc={doc} ctx={{}} />);
  expect(container.textContent).toContain("Hi Ana! Workouts: 0");
  expect(container.textContent).not.toContain("$state");
  const bad = structuredClone(doc);
  bad.screens[0]!.root.children.find((n) => n.id === "nd_home_t")!.props.text = "=$state.nope";
  rerender(<ScreenView screen={bad.screens[0]!} doc={bad} ctx={{}} />);
  expect(container.textContent).toContain("=$state.nope");
});

describe("lists with mock data", () => {
  const doc = (() => {
    const d = structuredClone(fitly);
    d.collections = [
      {
        id: "col_1",
        name: "workouts",
        fields: [
          { name: "title", type: "string" },
          { name: "reps", type: "number" },
        ],
        rows: [
          { title: "Squat", reps: 5 },
          { title: "Press", reps: 8 },
          { title: "Row", reps: 10 },
        ],
      },
    ];
    d.screens[0]!.root.children.push({
      id: "nd_list",
      type: "List",
      name: "Workouts",
      props: { gap: 8, source: "workouts" },
      events: {},
      children: [
        {
          id: "nd_row",
          type: "Text",
          name: "Row",
          props: {
            // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
            text: "=`${$item.title} x${$item.reps}`",
          },
          events: {},
          children: [],
        },
      ],
    });
    return d;
  })();

  it("repeats the template once per row with each row's values", () => {
    render(<ScreenView screen={doc.screens[0]!} doc={doc} ctx={{}} />);
    expect(screen.getByText("Squat x5")).toBeInTheDocument();
    expect(screen.getByText("Press x8")).toBeInTheDocument();
    expect(screen.getByText("Row x10")).toBeInTheDocument();
  });
  it("in the editor only the first row is selectable", () => {
    let picked = 0;
    render(
      <ScreenView
        screen={doc.screens[0]!}
        doc={doc}
        ctx={{ editing: true, onSelect: () => picked++ }}
      />,
    );
    screen.getByText("Squat x5").click();
    screen.getByText("Press x8").click();
    expect(picked).toBe(1);
  });
  it("an empty collection shows one sample row in the editor and nothing when running", () => {
    const empty = structuredClone(doc);
    empty.collections[0]!.rows = [];
    const { container, rerender } = render(
      <ScreenView screen={empty.screens[0]!} doc={empty} ctx={{ editing: true }} />,
    );
    expect(container.querySelectorAll("ul li")).toHaveLength(1);
    rerender(<ScreenView screen={empty.screens[0]!} doc={empty} ctx={{}} />);
    expect(container.querySelectorAll("ul li")).toHaveLength(0);
  });
  it("a source that matches nothing falls back to a plain stack", () => {
    const d = structuredClone(doc);
    d.screens[0]!.root.children.at(-1)!.props.source = "nope";
    const { container } = render(<ScreenView screen={d.screens[0]!} doc={d} ctx={{}} />);
    expect(container.querySelectorAll("ul li")).toHaveLength(1);
  });
});

describe("typography, spacing and elevation tokens", () => {
  it("publishes them as CSS variables on the screen", () => {
    const d = structuredClone(fitly);
    Object.assign(d.theme.tokens, {
      fontFamily: "mono",
      textScale: "1.2",
      spacing: "1.5",
      elevation: "4",
    });
    const { container } = render(<ScreenView screen={d.screens[0]!} doc={d} ctx={{}} />);
    const root = container.querySelector("[data-node-id]")!.parentElement as HTMLElement;
    expect(root.style.getPropertyValue("--ppm-spacing")).toBe("1.5");
    expect(root.style.getPropertyValue("--ppm-text-scale")).toBe("1.2");
    expect(root.style.getPropertyValue("--ppm-elevation")).toBe("4");
    expect(root.style.getPropertyValue("--ppm-font")).toContain("monospace");
  });
  it("leaves the font variable unset for the system font", () => {
    const { container } = render(<ScreenView screen={fitly.screens[0]!} doc={fitly} ctx={{}} />);
    const root = container.querySelector("[data-node-id]")!.parentElement as HTMLElement;
    expect(root.style.getPropertyValue("--ppm-font")).toBe("");
  });
});

describe("lists with a REST data source", () => {
  const doc = fitlyRest;
  const stats = doc.screens.find((s) => s.id === "scr_stats")!;
  const show = (ctx: object) => render(<ScreenView screen={stats} doc={doc} ctx={ctx} />);
  it("shows the sample rows in the editor and when ready", () => {
    show({ editing: true });
    expect(screen.getAllByText(/Leanne Graham/).length).toBeGreaterThan(0);
    cleanup();
    show({ dataStatus: { members: "ready" } });
    expect(screen.getByText("Ervin Howell · ervin@example.com")).toBeTruthy();
  });
  it.each([
    ["loading", "Loading…"],
    ["error", "Could not load the data"],
    ["empty", "Nothing here yet"],
  ] as const)("shows the %s state instead of rows", (status, text) => {
    const { container } = show({ dataStatus: { members: status } });
    expect(screen.getByText(text)).toBeTruthy();
    expect(container.textContent).not.toContain("Leanne");
  });
});

describe("forms", () => {
  const profile = fitlyForm.screens.find((s) => s.id === "scr_profile")!;
  const field = (value: string, error = "", shown = false) => ({ value, error, shown });
  const show = (forms: NonNullable<Parameters<typeof ScreenView>[0]["ctx"]["forms"]>) =>
    render(<ScreenView screen={profile} doc={fitlyForm} ctx={{ onEvent: () => {}, forms }} />);
  const base = (over: Record<string, ReturnType<typeof field>> = {}, valid = false) => ({
    fields: {
      "signup.email": field(""),
      "signup.password": field(""),
      "signup.confirm": field(""),
      ...over,
    },
    valid: { signup: valid },
    onField: () => {},
  });

  it("types into the field the simulator owns and reports it", () => {
    const seen: string[][] = [];
    show({ ...base({ "signup.email": field("a") }), onField: (...a) => seen.push(a) });
    const email = screen.getByLabelText("Email") as HTMLInputElement;
    expect(email.value).toBe("a");
    fireEvent.change(email, { target: { value: "ab" } });
    expect(seen).toEqual([["signup", "email", "ab"]]);
  });
  it("shows an error only when the simulator says it is shown, and marks the field invalid", () => {
    show(base({ "signup.email": field("x", "Enter a valid email address", true) }));
    expect(screen.getByTestId("field-error")).toHaveTextContent("Enter a valid email address");
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    cleanup();
    show(base({ "signup.email": field("x", "Enter a valid email address", false) }));
    expect(screen.queryByTestId("field-error")).toBeNull();
  });
  it("disables the submit button until the form is valid", () => {
    show(base());
    expect(screen.getByRole("button", { name: "Sign up" })).toBeDisabled();
    cleanup();
    show(base({}, true));
    expect(screen.getByRole("button", { name: "Sign up" })).toBeEnabled();
  });
  it("password fields hide their text; the canvas (no run mode) stays read-only", () => {
    show(base());
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    cleanup();
    render(<ScreenView screen={profile} doc={fitlyForm} ctx={{}} />);
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Sign up" })).toBeEnabled();
  });
});
