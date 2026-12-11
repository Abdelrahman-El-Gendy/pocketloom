import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();
const bg = (page: import("@playwright/test").Page, sel: string) =>
  frame(page)
    .locator(sel)
    .first()
    .evaluate((e) => getComputedStyle(e).backgroundColor);

test("theme: edit a colour, undo, presets, dark preview, contrast warning", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Theme" }).click();
  const panel = page.getByTestId("theme-panel");
  await expect(panel.getByTestId("contrast-ok")).toBeVisible();

  const button = '[data-node-type="Button"]';
  expect(await bg(page, button)).toBe("rgb(79, 70, 229)");

  // Edit primary via the hex field: the canvas button recolours.
  const primary = panel.getByLabel("Primary (light)", { exact: true });
  await primary.fill("#d97706");
  await primary.press("Enter");
  expect(await bg(page, button)).toBe("rgb(217, 119, 6)");
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await bg(page, button)).toBe("rgb(79, 70, 229)");

  // Invalid input is rejected and reverts.
  await primary.fill("nope");
  await primary.press("Enter");
  await expect(primary).toHaveValue("#4F46E5");

  // Preset is one undo step and also sets the radius.
  await panel.getByLabel("Preset").selectOption("harbor");
  expect(await bg(page, button)).toBe("rgb(29, 78, 216)");
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await bg(page, button)).toBe("rgb(79, 70, 229)");
  await panel.getByLabel("Preset").selectOption("bento");

  // Dark preview uses the dark half of the theme.
  await panel.getByRole("button", { name: "Dark" }).click();
  await expect(panel.getByRole("button", { name: "Dark", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(panel.getByRole("button", { name: "Light", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  // The phone frame's safe areas follow the theme too, not a hard-coded white.
  expect(await frame(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(
    "rgb(22, 18, 16)",
  );
  // Bento dark background #161210 on the screen surface behind the nodes.
  const screenBg = await frame(page)
    .locator("[data-node-id]")
    .first()
    .evaluate((e) => {
      let el: HTMLElement | null = e as HTMLElement;
      while (el && getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)")
        el = el.parentElement;
      return el ? getComputedStyle(el).backgroundColor : "";
    });
  expect(screenBg).toBe("rgb(22, 18, 16)");
  expect(await bg(page, button)).toBe("rgb(253, 186, 116)");
  await page.screenshot({ path: "e2e/theme-dark.png" });

  // A low-contrast pair raises a warning.
  await panel.getByRole("button", { name: "Light" }).click();
  const onPrimary = panel.getByLabel("On primary (light)", { exact: true });
  await onPrimary.fill("#C2410D");
  await onPrimary.press("Enter");
  await expect(panel.getByTestId("contrast-issues")).toContainText("On primary on primary (light)");
});
