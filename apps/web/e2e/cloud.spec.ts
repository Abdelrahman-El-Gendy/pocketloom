import { expect, test } from "@playwright/test";

// Full-stack flow. Requires the API: run with E2E_API_URL pointing at a running server.
test.skip(!process.env.E2E_API_URL, "E2E_API_URL not set");

test("sign in, save to cloud, autosave survives reload, preview code", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByRole("button", { name: "Open dev magic link" }).click();
  await expect(page).toHaveURL(/\/projects$/); // signing in lands on the dashboard
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Save to cloud" })).toBeVisible();

  await page.getByRole("button", { name: "Save to cloud" }).click();
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);

  await page.getByText("Welcome back!").first().click();
  await page
    .getByTestId("inspector")
    .getByLabel("Text", { exact: true })
    .fill("Persisted via autosave");
  await expect(page.getByTestId("save-state")).toHaveText("Saved", { timeout: 10_000 });

  await page.reload();
  await expect(page.getByText("Persisted via autosave").first()).toBeVisible();

  await page.getByRole("button", { name: "Preview on device" }).click();
  await expect(page.getByTestId("preview-code")).toHaveText(/^[A-Z2-9]{6}$/);
  // The QR code encodes the same session as the typed code, in the shape the companion app parses.
  const code = (await page.getByTestId("preview-code").textContent()) ?? "";
  const qr = page.getByTestId("pairing-qr");
  await expect(qr).toBeVisible();
  const link = await qr.getAttribute("data-pair-url");
  expect(link).toMatch(/^pocketloom:\/\/pair\?s=http[^&]+&c=/);
  expect(link?.endsWith(`&c=${code}`)).toBe(true);
  expect(await qr.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(100);
  await expect(page.getByTestId("pair-server")).toContainText("http://localhost:");
  await page.screenshot({ path: "e2e/cloud.png" });
});
