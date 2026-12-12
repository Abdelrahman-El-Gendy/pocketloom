import { expect, test } from "@playwright/test";

test("modal screens: make one a sheet, the start screen is refused, generated Kotlin follows", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  const panel = page.getByTestId("flow-panel");
  const presentation = panel.getByRole("group", { name: "Presentation" });

  // The start screen can't be a sheet: there would be nothing beneath it.
  await page.getByTestId("flow-card-scr_home").click();
  await presentation.getByRole("button", { name: "Modal sheet" }).click();
  await expect(page.getByTestId("flow-error")).toContainText("start screen");
  await expect(presentation.getByRole("button", { name: "Full screen" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Another screen can.
  await page.getByTestId("flow-card-scr_stats").click();
  await presentation.getByRole("button", { name: "Modal sheet" }).click();
  await expect(presentation.getByRole("button", { name: "Modal sheet" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Design" }).click();
  await page.getByLabel("Generated file").selectOption({ label: "fitly/Navigation.kt" });
  await expect(page.getByTestId("code-view")).toContainText("ModalBottomSheet(");
  await expect(page.getByTestId("code-view")).toContainText('setOf("/stats")');
});
