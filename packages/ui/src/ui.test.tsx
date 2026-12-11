import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { Button, Dialog, NumberField, Tabs, TreeView } from "./index";

it("Button is keyboard activatable", async () => {
  const f = vi.fn();
  render(<Button onClick={f}>Go</Button>);
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  expect(f).toHaveBeenCalled();
});
it("Tabs switch content", async () => {
  render(
    <Tabs
      tabs={[
        { value: "a", label: "A", content: "ca" },
        { value: "b", label: "B", content: "cb" },
      ]}
    />,
  );
  await userEvent.click(screen.getByRole("tab", { name: "B" }));
  expect(screen.getByText("cb")).toBeInTheDocument();
});
function DialogHarness() {
  const [o, s] = useState(true);
  return (
    <Dialog open={o} onOpenChange={s} title="Hello">
      x
    </Dialog>
  );
}
it("Dialog opens and closes with Escape", async () => {
  render(<DialogHarness />);
  expect(screen.getByRole("dialog", { name: "Hello" })).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("NumberField arrow keys and clamping", async () => {
  const f = vi.fn();
  render(<NumberField label="Gap" value={5} onChange={f} max={5} />);
  await userEvent.click(screen.getByLabelText("Gap"));
  await userEvent.keyboard("{ArrowUp}");
  expect(f).toHaveBeenCalledWith(5);
  await userEvent.keyboard("{ArrowDown}");
  expect(f).toHaveBeenLastCalledWith(4);
});
it("TreeView arrow navigation", async () => {
  const f = vi.fn();
  render(
    <TreeView
      items={[{ id: "1", label: "One", children: [{ id: "2", label: "Two" }] }]}
      selectedId="1"
      onSelect={f}
    />,
  );
  screen.getByRole("treeitem", { name: "One" }).focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(f).toHaveBeenCalledWith("2");
});
