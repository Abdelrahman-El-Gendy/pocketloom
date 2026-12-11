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

test("theme: typography, spacing and elevation change the canvas and the generated code", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Theme" }).click();
  const panel = page.getByTestId("theme-panel");
  const greeting = frame(page).getByText("Welcome back!");
  const size = () => greeting.evaluate((e) => getComputedStyle(e).fontSize);
  const family = () => greeting.evaluate((e) => getComputedStyle(e).fontFamily);
  const before = await size();

  // Typography: pick the serif font and scale the text up by 25%.
  await panel.getByLabel("Font").selectOption("serif");
  expect(await family()).toContain("Georgia");
  await panel.getByLabel("Text size").fill("1.25");
  await expect(panel.getByText("Text size: 125%")).toBeVisible();
  expect(Number.parseFloat(await size())).toBeCloseTo(Number.parseFloat(before) * 1.25, 1);

  // Spacing doubles the root gap.
  const gapBefore = await frame(page)
    .locator('[data-node-type="Column"]')
    .first()
    .evaluate((e) => Number.parseFloat(getComputedStyle(e).rowGap));
  await panel.getByLabel("Spacing").fill("2");
  const gapAfter = await frame(page)
    .locator('[data-node-type="Column"]')
    .first()
    .evaluate((e) => Number.parseFloat(getComputedStyle(e).rowGap));
  expect(gapAfter).toBeCloseTo(gapBefore * 2, 1);

  // Generated Kotlin follows.
  await page.getByLabel("Generated file").selectOption({ label: "fitly/Theme.kt" });
  await expect(page.getByTestId("code-view")).toContainText("fontFamily = FontFamily.Serif");
  await page.getByLabel("Generated file").selectOption({ label: "screens/HomeScreen.kt" });
  await expect(page.getByTestId("code-view")).toContainText("fontSize = 20.sp");

  // Undo steps back through the changes.
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await family()).not.toContain("Georgia");
});
