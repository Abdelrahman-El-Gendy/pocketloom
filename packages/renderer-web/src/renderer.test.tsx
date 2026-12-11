import { fitly, fitlyStateful } from "@pocketloom/ppm";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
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
