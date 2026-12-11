import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("capabilities wizard: enable, explain, ask, generated manifests follow", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Access" }).click();
  const panel = page.getByTestId("capabilities-panel");
  const camera = panel.getByTestId("cap-camera");

  // 1. Enable: the reason is required and lint complains until it is given.
  await camera.getByRole("checkbox").check();
  await expect(camera.getByRole("alert")).toContainText("reason is required");
  await expect(page.locator(".lint")).toContainText("camera needs a reason");

  // 2. Explain: the prompt preview shows what the user will read.
  await camera.getByLabel("Why does the app need it?").fill("Scan your meal");
  await camera.getByLabel("Why does the app need it?").blur();
  await expect(camera.getByRole("alert")).toHaveCount(0);
  await expect(camera.getByTestId("prompt-camera")).toContainText("Scan your meal");
  await expect(page.locator(".lint")).toContainText("Camera is on but no action ever asks for it");

  // 3. Ask: attach the request to the Start workout button.
  await expect(camera.getByRole("button", { name: /Select a component/ })).toBeDisabled();
  await frame(page).getByText("Start workout").click();
  await page.getByRole("tab", { name: "Access" }).click();
  await camera.getByRole("button", { name: "Ask when StartWorkout is tapped" }).click();
  await expect(camera).toContainText("Home › StartWorkout.onClick");
  await expect(page.locator(".lint")).not.toContainText("Camera is on but no action");

  // Generated code for both platforms follows.
  await page.getByLabel("Generated file").selectOption({ label: "screens/HomeScreen.kt" });
  await expect(page.getByTestId("code-view")).toContainText('Permissions.request("camera")');
  await page.getByLabel("Generated file").selectOption({ label: "fitly/IosPermissions.kt" });
  await expect(page.getByTestId("code-view")).toContainText(
    "AVCaptureDevice.requestAccessForMediaType",
  );

  // Undo removes the ask again.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(camera).toContainText("Nothing asks for it yet.");
});
