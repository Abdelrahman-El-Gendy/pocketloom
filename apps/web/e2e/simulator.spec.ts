import { expect, test } from "@playwright/test";
import { fitlyFlow } from "@pocketloom/ppm";

test.skip(!process.env.E2E_API_URL, "needs the API server");

test("simulator: state, permissions, navigation with params, tabs", async ({ page }) => {
  // Sign in and open the flow fixture as a cloud project.
  await page.goto("/login");
  await page.getByLabel("Email").fill(`sim-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByRole("button", { name: "Open dev magic link" }).click();
  await expect(page.getByRole("button", { name: "Save to cloud" })).toBeVisible();
  const res = await page.request.post(`${process.env.E2E_API_URL}/v1/projects`, {
    data: { doc: fitlyFlow },
    headers: { origin: "http://localhost:5173" },
  });
  expect(res.ok()).toBe(true);
  const { id } = await res.json();
  await page.goto(`/p/${id}`);

  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  const phone = sim.getByTestId("device-frame");
  await expect(phone.getByText("Hi Ana! Workouts: 0")).toBeVisible();
  await expect(sim.getByTestId("sim-tab-scr_stats")).toBeVisible();

  // Tap: the fixture's actions run in order (count, done, navigate with the live count as :id),
  // then the camera ask raises a dialog that blocks the app until it is answered.
  await phone.getByRole("button", { name: "Start workout" }).click();
  await expect(sim.getByTestId("sim-var-count")).toHaveText("1");
  await expect(sim.getByTestId("sim-route")).toContainText("/workout/:id");
  await expect(sim.getByTestId("sim-route")).toContainText('"id":"1"');
  await expect(phone.getByText("Workout #1")).toBeVisible();
  await expect(sim.getByTestId("sim-tab-scr_home")).toHaveCount(0); // tabs hide on pushed screens
  const prompt = sim.getByTestId("sim-prompt");
  await expect(prompt).toContainText("Scan your meal to log calories");
  await prompt.getByRole("button", { name: "Don’t allow" }).click();
  await expect(sim.getByTestId("sim-permissions")).toContainText("camera: denied");

  // Back, tap again: the denial is remembered (no second dialog) and the next id is passed.
  await phone.getByRole("button", { name: "Back" }).click();
  await expect(phone.getByText("Hi Ana! Workouts: 1")).toBeVisible();
  await phone.getByRole("button", { name: "Start workout" }).click();
  await expect(sim.getByTestId("sim-route")).toContainText('"id":"2"');
  await expect(sim.getByTestId("sim-prompt")).toHaveCount(0);

  // Back returns to Home; tabs switch screens; Restart resets state.
  await phone.getByRole("button", { name: "Back" }).click();
  await expect(sim.getByTestId("sim-tab-scr_home")).toBeVisible();
  await sim.getByTestId("sim-tab-scr_stats").click();
  await expect(sim.getByTestId("sim-route")).toHaveText("/stats");
  await sim.getByRole("button", { name: "Restart" }).click();
  await expect(sim.getByTestId("sim-var-count")).toHaveText("0");
  await expect(sim.getByTestId("sim-route")).toHaveText("/home");
  await page.screenshot({ path: "e2e/simulator.png" });
});
