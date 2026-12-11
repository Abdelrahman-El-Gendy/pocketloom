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
