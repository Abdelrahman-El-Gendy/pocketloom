import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("flow: graph, tabs, routes with parameters, generated navigation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  const flow = page.getByTestId("flow-view");
  await expect(flow).toBeVisible();
  await expect(flow.locator(".flow-card")).toHaveCount(5);
  await expect(page.getByTestId("flow-edge-scr_home-scr_workout")).toHaveCount(1);
  await expect(page.getByTestId("flow-card-scr_home")).toContainText("Start");

  // Routes are validated: a duplicate is refused with an explanation and nothing changes.
  const panel = page.getByTestId("flow-panel");
  await page.getByTestId("flow-card-scr_workout").click();
  await panel.getByLabel("Route").fill("/home");
  await panel.getByLabel("Route").press("Enter");
  await expect(panel.getByRole("alert").first()).toContainText("already used");
  await expect(page.getByTestId("flow-card-scr_workout")).toContainText("/workout");

  // Add a screen with a route parameter.
  await panel.getByRole("button", { name: "Add screen" }).click();
  await expect(flow.locator(".flow-card")).toHaveCount(6);
  await panel.getByLabel("Name").fill("Workout detail");
  await panel.getByLabel("Name").press("Enter");
  await panel.getByLabel("Route").fill("/workout/:id");
  await panel.getByLabel("Route").press("Enter");
  await expect(panel).toContainText("$route.id");

  // Point Start workout at it. The action now asks for :id; a bad expression is explained.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Design" }).click();
  await frame(page).getByText("Start workout").click();
  const inspector = page.getByTestId("inspector");
  await inspector.getByLabel("Action 1 screen").selectOption({ label: "Workout detail" });
  const arg = inspector.getByLabel("Action 1 :id");
  await arg.fill("$state.nope");
  await expect(inspector.getByTestId("actions-onClick").getByRole("alert")).toContainText(
    "Unknown state",
  );
  // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax, not a JS template
  await arg.fill("`W${1 + 1}`");
  await arg.press("Enter");
  await expect(inspector.getByTestId("actions-onClick").getByRole("alert")).toHaveCount(0);
  await page.getByLabel("Generated file").selectOption({ label: "screens/HomeScreen.kt" });
  await expect(page.getByTestId("code-view")).toContainText('navigator.navigate("/workout/:id"');

  // Tabs: two tab screens turn on the bottom bar in the generated navigation.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  await page.getByTestId("flow-card-scr_home").click();
  await panel.getByLabel("Show this screen as a tab").check();
  await panel.getByLabel("Tab label").fill("Today");
  await panel.getByLabel("Tab label").press("Enter");
  await page.getByTestId("flow-card-scr_stats").click();
  await panel.getByLabel("Show this screen as a tab").check();
  await panel.getByRole("button", { name: "Tabs", exact: true }).click();
  await page.getByLabel("Generated file").selectOption({ label: "fitly/Navigation.kt" });
  const code = page.getByTestId("code-view");
  await expect(code).toContainText("NavigationBarItem");
  await expect(code).toContainText('Tab("/home", "Today", "home")');

  // Reorder tabs, then undo everything back to a stack.
  await panel.getByRole("button", { name: "Move Today down" }).click();
  await expect(code).toContainText('Tab("/stats"');
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(code).toContainText('Tab("/home", "Today", "home")');

  // A tab cannot need parameters: lint says so, and the card shows the issue.
  await page.getByTestId("flow-card-scr_stats").click();
  await panel.getByLabel("Route").fill("/stats/:id");
  await panel.getByLabel("Route").press("Enter");
  await expect(page.locator(".lint")).toContainText(
    "is a tab but its route /stats/:id needs parameters",
  );
  await expect(page.getByTestId("flow-card-scr_stats")).toContainText("issue");
  await page.screenshot({ path: "e2e/flow.png" });
});
