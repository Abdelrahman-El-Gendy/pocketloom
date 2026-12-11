import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Independent proof that the QR in the editor decodes to the pairing link: scan the rendered PNG with zbar.
test.skip(!process.env.E2E_API_URL, "needs the API server");
test("the editor's QR code decodes to its pairing link", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(`qr-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByRole("button", { name: "Open dev magic link" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.goto("/");
  await page.getByRole("button", { name: "Save to cloud" }).click();
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Preview on device" }).click();
  const qr = page.getByTestId("pairing-qr");
  await expect(qr).toBeVisible();
  const link = (await qr.getAttribute("data-pair-url")) ?? "";
  const png = "/private/tmp/claude-502/s/156522530788/scratchpad/qr.png";
  writeFileSync(png, await qr.screenshot());
  const decoded = execFileSync("zbarimg", ["--quiet", "--raw", png]).toString().trim();
  expect(decoded).toBe(link);
});
