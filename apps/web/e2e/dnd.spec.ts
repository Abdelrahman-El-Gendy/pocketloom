import { expect, test } from "@playwright/test";

const home = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();
const order = async (page: import("@playwright/test").Page) =>
  home(page)
    .locator("[data-node-id]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-node-type")));

test("palette: drag a component onto a screen, undo, and keyboard add", async ({ page }) => {
  await page.goto("/");
  const before = await order(page);
  await page
    .locator('[data-palette-type="Card"]')
    .dragTo(home(page), { targetPosition: { x: 150, y: 400 } });
  const after = await order(page);
  expect(after.length).toBe(before.length + 1);
  expect(after).toContain("Card");
  // Dropping in the empty area of the screen appends to the root, and the new node is selected.
  await expect(page.getByTestId("inspector")).toContainText("Card");
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await order(page)).toEqual(before);

  // Keyboard/click add: with the button selected, the new node goes after it in the same parent.
  await home(page).getByText("Start workout").click();
  await page.locator('[data-palette-type="Switch"]').click();
  const kb = await order(page);
  expect(kb.at(-1)).toBe("Switch");
});

test("canvas: drag a node to reorder it, delete with the Delete key", async ({ page }) => {
  await page.goto("/");
  const before = await order(page);
  const text = home(page).getByText("Welcome back!");
  const button = home(page).getByText("Start workout");
  const tb = (await button.boundingBox())!;
  // Drop the greeting below the button (lower half of the button).
  await text.dragTo(button, { targetPosition: { x: 10, y: Math.max(1, tb.height - 2) } });
  const moved = await order(page);
  expect(moved.length).toBe(before.length);
  expect(moved).not.toEqual(before);
  expect(moved.indexOf("Text")).toBeGreaterThan(moved.indexOf("Button"));

  await page.getByRole("button", { name: "Undo" }).click();
  expect(await order(page)).toEqual(before);

  await home(page).getByText("Welcome back!").click();
  await page.keyboard.press("Delete");
  expect((await order(page)).length).toBe(before.length - 1);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await order(page)).toEqual(before);
});

test("canvas: dropping a node onto itself is a no-op", async ({ page }) => {
  await page.goto("/");
  const before = await order(page);
  const text = home(page).getByText("Welcome back!");
  await text.dragTo(text);
  expect(await order(page)).toEqual(before);
});
