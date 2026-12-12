import { expect, test } from "@playwright/test";

test("drawer navigation: choose it, add menu items, run it, generated Kotlin follows", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  const panel = page.getByTestId("flow-panel");
  await panel.getByRole("button", { name: "Drawer", exact: true }).click();
  await expect(panel).toContainText("A side menu switches between its screens");

  // Two destinations turn the menu on. The lint warning goes away once there are two.
  await page.getByTestId("flow-card-scr_home").click();
  await panel.getByLabel("Show this screen in the menu").check();
  await expect(page.locator(".lint")).toContainText("at least two destinations");
  await page.getByTestId("flow-card-scr_stats").click();
  await panel.getByLabel("Show this screen in the menu").check();
  await expect(page.locator(".lint")).not.toContainText("at least two destinations");

  // Run it: a menu button appears, opens the menu, and choosing an item switches screens.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  await expect(sim.getByTestId("sim-tab-scr_home")).toHaveCount(0); // no bottom bar
  await sim.getByRole("button", { name: "Open menu" }).click();
  const drawer = sim.getByTestId("sim-drawer");
  await expect(drawer.getByRole("button", { name: "Stats" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Home" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // Back closes the menu first.
  await sim.getByRole("button", { name: "← Back" }).click();
  await expect(drawer).toHaveCount(0);
  await sim.getByRole("button", { name: "Open menu" }).click();
  await drawer.getByRole("button", { name: "Stats" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(sim.getByTestId("sim-route")).toContainText("/stats");
  await expect(sim.getByText("This week: 4 workouts")).toBeVisible();

  // The generated navigation uses a modal drawer.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Design" }).click();
  await page.getByLabel("Generated file").selectOption({ label: "fitly/Navigation.kt" });
  await expect(page.getByTestId("code-view")).toContainText("ModalNavigationDrawer(");
  await expect(page.getByTestId("code-view")).toContainText("NavigationDrawerItem(");
});
