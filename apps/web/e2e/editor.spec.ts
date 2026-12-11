import { expect, test } from "@playwright/test";

test("open project, select node, change text, undo/redo, view generated code", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("device-frame")).toHaveCount(5);
  await page.getByText("Welcome back!").first().click();
  const input = page.getByTestId("inspector").getByLabel("Text", { exact: true });
  await expect(input).toHaveValue("Welcome back!");
  await input.fill("Hello Pocketloom");
  await expect(page.getByText("Hello Pocketloom").first()).toBeVisible();
  await expect(page.getByTestId("code-view")).toContainText("Hello Pocketloom");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Welcome back!").first()).toBeVisible();
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.getByText("Hello Pocketloom").first()).toBeVisible();
  await page.screenshot({ path: "e2e/editor.png" });
});
