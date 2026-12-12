import { expect, test } from "@playwright/test";
import { fitlyGuard } from "@pocketloom/ppm";

test("guards: add one in the Flow panel, see the dashed arrow, and the simulator follows it", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  const panel = page.getByTestId("flow-panel");
  await page.getByTestId("flow-card-scr_workout").click();

  await panel.getByLabel("Require a condition to open this screen").check();
  await panel.getByLabel("Condition", { exact: true }).fill("false");
  await panel.getByLabel("Condition", { exact: true }).press("Enter");
  await panel.getByLabel("Otherwise go to").selectOption({ label: "Stats" });
  await expect(page.getByTestId("flow-edge-scr_workout-scr_stats")).toHaveAttribute(
    "data-guard",
    "true",
  );

  // Home's button opens Workout, but the guard is false, so it lands on Stats.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  await sim.getByTestId("device-frame").getByRole("button", { name: "Start workout" }).click();
  await expect(sim.getByTestId("sim-route")).toHaveText("/stats");

  // Make the condition true and it opens Workout.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  await page.getByTestId("flow-card-scr_workout").click();
  await panel.getByLabel("Condition", { exact: true }).fill("true");
  await panel.getByLabel("Condition", { exact: true }).press("Enter");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  await sim.getByTestId("device-frame").getByRole("button", { name: "Start workout" }).click();
  await expect(sim.getByTestId("sim-route")).toHaveText("/workout");

  // Turning the guard off removes the arrow's dashes with it.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Flow" }).click();
  await page.getByTestId("flow-card-scr_workout").click();
  await panel.getByLabel("Require a condition to open this screen").uncheck();
  await expect(page.getByTestId("flow-edge-scr_workout-scr_stats")).toHaveCount(0);
});

test("guards: the Profile tab sends you to Sign in until you have signed in", async ({ page }) => {
  test.skip(!process.env.E2E_API_URL, "needs the API server");
  await page.goto("/login");
  await page.getByLabel("Email").fill(`guard-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByRole("button", { name: "Open dev magic link" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  const res = await page.request.post(`${process.env.E2E_API_URL}/v1/projects`, {
    data: { doc: fitlyGuard },
    headers: { origin: "http://localhost:5173" },
  });
  expect(res.ok()).toBe(true);
  const { id } = await res.json();
  await page.goto(`/p/${id}`);

  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  const phone = sim.getByTestId("device-frame");
  await sim.getByTestId("sim-tab-scr_profile").click();
  await expect(phone.getByText("Please sign in")).toBeVisible();
  await expect(sim.getByTestId("sim-route")).toHaveText("/sign-in");
  await phone.getByRole("button", { name: "Sign in" }).click();
  await expect(sim.getByTestId("sim-route")).toHaveText("/profile");
  await expect(sim.getByTestId("sim-var-signedIn")).toHaveText("true");

  // The generated navigation checks the guard on arrival.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Design" }).click();
  await page.getByLabel("Generated file").selectOption({ label: "fitly/Navigation.kt" });
  await expect(page.getByTestId("code-view")).toContainText("private fun resolveGuards(");
  await expect(page.getByTestId("code-view")).toContainText("AppState.signedIn");
});
