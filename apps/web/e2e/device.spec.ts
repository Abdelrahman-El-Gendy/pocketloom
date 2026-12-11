import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("simulator device panel: offline, location, camera and permission states", async ({
  page,
}) => {
  await page.goto("/");
  // Turn the camera on and ask for it when Start workout is tapped.
  await page.getByRole("tab", { name: "Access" }).click();
  const camera = page.getByTestId("cap-camera");
  await camera.getByRole("checkbox").check();
  await camera.getByLabel("Why does the app need it?").fill("Scan your meal");
  await camera.getByLabel("Why does the app need it?").blur();
  await frame(page).getByText("Start workout").click();
  await page.getByRole("tab", { name: "Access" }).click();
  await camera.getByRole("button", { name: "Ask when StartWorkout is tapped" }).click();

  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  const device = sim.getByTestId("device-panel");
  const log = sim.getByTestId("sim-log");

  // Offline shows a banner and is logged; going online clears it. Restart keeps the setting.
  await device.getByLabel("Online").uncheck();
  await expect(sim.getByTestId("sim-offline")).toBeVisible();
  await expect(log).toContainText("network: offline");
  await sim.getByRole("button", { name: "Restart" }).click();
  await expect(sim.getByTestId("sim-offline")).toBeVisible();
  await device.getByLabel("Online").check();
  await expect(sim.getByTestId("sim-offline")).toHaveCount(0);

  // Location: pick a place, type coordinates (bad input reverts), drop the fix.
  await device.getByLabel("Location").selectOption("Cairo");
  await expect(device.getByLabel("Latitude")).toHaveValue("30.0444");
  await expect(log).toContainText("location: 30.0444, 31.2357");
  await device.getByLabel("Latitude").fill("200");
  await device.getByLabel("Latitude").press("Enter");
  await expect(device.getByLabel("Latitude")).toHaveValue("30.0444");
  await device.getByLabel("Latitude").fill("10.5");
  await device.getByLabel("Latitude").press("Enter");
  await expect(log).toContainText("location: 10.5000, 31.2357");
  await device.getByLabel("Location").selectOption("No GPS fix");
  await expect(device.getByLabel("Latitude")).toHaveCount(0);
  await expect(log).toContainText("location: no fix");

  // Camera.
  await device.getByLabel("Camera", { exact: true }).selectOption("none");
  await expect(log).toContainText("camera: unavailable");

  // Permission states: forced denied means no dialog; not asked brings the dialog back.
  await device.getByLabel("Permission state of camera").selectOption("denied");
  await frame(page).getByText("Start workout").click();
  await expect(sim.getByTestId("sim-prompt")).toHaveCount(0);
  await expect(sim.getByTestId("sim-permissions")).toContainText("camera: denied");
  // The tap still navigated on, so return to Home before asking again.
  await sim.getByRole("button", { name: "← Back" }).click();
  await device.getByLabel("Permission state of camera").selectOption("notDetermined");
  await frame(page).getByText("Start workout").click();
  await expect(sim.getByTestId("sim-prompt")).toContainText("Scan your meal");
  // Forcing a state while the dialog is open closes it.
  await device.getByLabel("Permission state of camera").selectOption("granted");
  await expect(sim.getByTestId("sim-prompt")).toHaveCount(0);
});
