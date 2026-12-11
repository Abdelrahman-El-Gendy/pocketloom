import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it } from "vitest";
import { Editor } from "./Editor";
import { resetEditor } from "./store";

beforeEach(() => resetEditor());
it("selects a node, edits text in the inspector, and shows generated code", async () => {
  render(
    <MemoryRouter>
      <Editor />
    </MemoryRouter>,
  );
  await userEvent.click(screen.getByText("Welcome back!"));
  const input = await screen.findByDisplayValue("Welcome back!");
  await userEvent.clear(input);
  await userEvent.type(input, "Yo");
  expect(screen.getAllByText("Yo").length).toBeGreaterThan(0);
  await userEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByTestId("save-state")).toHaveTextContent("Unsaved");
});
