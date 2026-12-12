import { expect, test } from "@playwright/test";

const view = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("group", { name: "View" }).getByRole("button", { name }).click();

test("deep links: turn them on, see each screen's link, and open one in the simulator", async ({
  page,
}) => {
  await page.goto("/");
  await view(page, "Flow");
  const panel = page.getByTestId("flow-panel");
  await panel.getByLabel("Open the app from links").check();
  await expect(panel.getByLabel("Link scheme")).toHaveValue("fitly");
  await expect(panel.getByTestId("link-list")).toContainText("fitly://open/stats");

  // A scheme the system owns is refused with a message, and nothing changes.
  await panel.getByLabel("Link scheme").fill("https");
  await panel.getByLabel("Link scheme").press("Enter");
  await expect(panel.getByText(/reserved by the system/).first()).toBeVisible();
  await expect(panel.getByLabel("Link scheme")).toHaveValue("fitly");

  await panel.getByLabel("Link scheme").fill("myfit");
  await panel.getByLabel("Link scheme").press("Enter");
  await expect(panel.getByTestId("link-list")).toContainText("myfit://open/stats");

  await view(page, "Run");
  const sim = page.getByTestId("simulator");
  await sim.getByLabel("Open link").fill("myfit://open/stats");
  await sim.getByRole("button", { name: "Open link" }).click();
  await expect(sim.getByTestId("sim-route")).toHaveText("/stats");

  // A link that matches nothing shows a message, leaves the app where it was and is logged.
  await sim.getByLabel("Open link").fill("myfit://open/nowhere");
  await sim.getByRole("button", { name: "Open link" }).click();
  await expect(sim.getByRole("alert")).toHaveText("No screen matches that link");
  await expect(sim.getByTestId("sim-route")).toHaveText("/stats");
  await expect(sim.getByTestId("sim-log")).toContainText("link ignored: myfit://open/nowhere");
});

test("deep links: turning them off removes the simulator's link box", async ({ page }) => {
  await page.goto("/");
  await view(page, "Flow");
  const panel = page.getByTestId("flow-panel");
  await panel.getByLabel("Open the app from links").check();
  await view(page, "Run");
  await expect(page.getByLabel("Open link")).toBeVisible();
  await view(page, "Flow");
  await panel.getByLabel("Open the app from links").uncheck();
  await view(page, "Run");
  await expect(page.getByLabel("Open link")).toHaveCount(0);
});
