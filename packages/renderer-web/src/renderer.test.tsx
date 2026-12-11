import { fitly } from "@pocketloom/ppm";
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
