import { test } from "@playwright/test";

test("design-system screenshots (light, dark, compact)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByText("Welcome back!").first().click();
  await page.screenshot({ path: "e2e/ds-light.png" });
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.screenshot({ path: "e2e/ds-dark.png" });
  await page.getByRole("button", { name: "Use compact density" }).click();
  await page.screenshot({ path: "e2e/ds-dark-compact.png" });
});

test("drag in progress shows the drop indicator", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const frame = page.getByTestId("device-frame").first();
  const fb = (await frame.boundingBox())!;
  const item = page.locator('[data-palette-type="Card"]');
  const ib = (await item.boundingBox())!;
  await page.mouse.move(ib.x + 10, ib.y + 10);
  await page.mouse.down();
  await page.mouse.move(fb.x + 100, fb.y + 120, { steps: 8 });
  await page.mouse.move(fb.x + 110, fb.y + 190, { steps: 4 });
  await page.screenshot({ path: "e2e/dnd-drag.png" });
  await page.mouse.up();
});
