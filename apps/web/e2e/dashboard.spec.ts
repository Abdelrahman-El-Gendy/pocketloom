import { expect, type Page, test } from "@playwright/test";

test.skip(!process.env.E2E_API_URL, "E2E_API_URL not set");

async function signIn(page: Page) {
  await page.goto("/login");
  await page
    .getByLabel("Email")
    .fill(`dash-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`);
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByRole("button", { name: "Open dev magic link" }).click();
  await expect(page).toHaveURL(/\/projects$/);
}

test("empty dashboard, wizard validation, create, search, rename, duplicate, delete", async ({
  page,
}) => {
  await signIn(page);
  await expect(page.getByTestId("dash-empty")).toContainText("Create your first app");

  // Wizard: validation gates each step.
  await page.getByTestId("new-project").first().click();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByTestId("wiz-next")).toBeDisabled();
  await page.getByTestId("wiz-name").fill("Bento Eats");
  await expect(page.getByTestId("wiz-appid")).toHaveValue("com.example.bentoeats");
  await page.getByTestId("wiz-appid").fill("Bento");
  await expect(page.getByRole("alert")).toContainText("reverse-domain");
  await expect(page.getByTestId("wiz-next")).toBeDisabled();
  await page.getByTestId("wiz-appid").fill("com.studio.bento");
  await expect(page.getByTestId("wiz-next")).toBeEnabled();
  await page.getByTestId("wiz-next").click();

  await page.getByLabel("Custom", { exact: false }).check();
  await page.getByRole("textbox", { name: "Primary colour" }).fill("nope");
  await expect(page.getByTestId("wiz-next")).toBeDisabled();
  await page.getByRole("textbox", { name: "Primary colour" }).fill("#0F766E");
  await page.getByTestId("wiz-next").click();

  await page.getByLabel(/Fitly: tabs and route params/).check();
  await page.getByTestId("wiz-next").click();
  await expect(page.getByText("com.studio.bento")).toBeVisible();
  await expect(page.getByText("Custom #0F766E")).toBeVisible();
  await page.getByTestId("wiz-create").click();

  // Lands in the editor with the template and theme applied.
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Bento Eats").first()).toBeVisible();

  // Back on the dashboard the project is listed with a rendered thumbnail.
  await page.getByTestId("to-projects").click();
  const card = page.getByTestId("proj-card").filter({ hasText: "Bento Eats" });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("com.studio.bento");
  await expect(card.locator(".thumb [data-screen-id]").first()).toBeAttached();

  // Search.
  await page.getByLabel("Search projects").fill("zzz");
  await expect(page.getByTestId("dash-nomatch")).toBeVisible();
  await page.getByLabel("Search projects").fill("bento");
  await expect(card).toBeVisible();
  await page.getByLabel("Search projects").fill("");

  // Rename.
  await card.getByRole("button", { name: /Actions for Bento Eats/ }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Bento Eats 2");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByTestId("proj-card").filter({ hasText: "Bento Eats 2" })).toHaveCount(1);

  // Duplicate.
  const renamed = page.getByTestId("proj-card").filter({ hasText: "Bento Eats 2" });
  await renamed.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByTestId("proj-card")).toHaveCount(2);
  await expect(page.getByText("Bento Eats 2 copy")).toBeVisible();
  await page.screenshot({ path: "e2e/dashboard.png" });

  // Delete asks first, and cancelling keeps the project.
  const copy = page.getByTestId("proj-card").filter({ hasText: "Bento Eats 2 copy" });
  await copy.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("proj-card")).toHaveCount(2);
  await copy.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByTestId("confirm-delete").click();
  await expect(page.getByTestId("proj-card")).toHaveCount(1);
});

test("dashboard redirects to sign in when logged out", async ({ page }) => {
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login$/);
});

test("blank template creates a one-screen project", async ({ page }) => {
  await signIn(page);
  await page.goto("/new");
  await page.getByTestId("wiz-name").fill("Empty Canvas");
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-next").click();
  await expect(page.getByText("Blank · 1 screen")).toBeVisible();
  await page.getByTestId("wiz-create").click();
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
});
