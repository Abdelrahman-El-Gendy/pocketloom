import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("state: declare variables, bind text, set from an action, generated code follows", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "State" }).click();
  const panel = page.getByTestId("state-panel");

  // Name validation: reserved word and bad characters are rejected before anything changes.
  await panel.getByLabel("Variable name").fill("class");
  await expect(panel.getByRole("status")).toContainText("reserved");
  await expect(panel.getByRole("button", { name: "Add" })).toBeDisabled();
  await panel.getByLabel("Variable name").fill("2fast");
  await expect(panel.getByRole("status")).toContainText("not starting with a digit");

  // Add a number variable.
  await panel.getByLabel("Variable name").fill("count");
  await panel.getByLabel("Variable type").selectOption("number");
  await panel.getByRole("button", { name: "Add" }).click();
  await expect(panel.getByTestId("var-count")).toBeVisible();
  await expect(panel.getByRole("status")).toHaveText("");
  // Duplicates are rejected.
  await panel.getByLabel("Variable name").fill("count");
  await expect(panel.getByRole("status")).toContainText("already exists");
  await panel.getByLabel("Variable name").fill("");

  // Bind the greeting to it.
  await frame(page).getByText("Welcome back!").click();
  const inspector = page.getByTestId("inspector");
  const text = inspector.getByLabel("Text", { exact: true });
  // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax, not a JS template
  await text.fill("=`Count: ${$state.count}`");
  await expect(inspector.getByTestId("binding-preview")).toHaveText("= Count: 0");
  await expect(frame(page).getByText("Count: 0")).toBeVisible();

  // A broken binding explains itself and keeps showing the source.
  await text.fill("=$state.nope");
  await expect(inspector.getByRole("alert")).toContainText("Unknown state");
  await expect(page.locator(".lint")).toContainText("Greeting.text");
  // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax, not a JS template
  await text.fill("=`Count: ${$state.count}`");

  // Changing the initial value updates the design-time preview.
  await page.getByRole("tab", { name: "State" }).click();
  const initial = panel.getByLabel("Initial value of count");
  await initial.fill("5");
  await initial.press("Enter");
  await expect(frame(page).getByText("Count: 5")).toBeVisible();

  // Button action: set count = count + 1.
  await frame(page).getByText("Start workout").click();
  await inspector.getByLabel("Add action to onClick").selectOption("setState");
  await inspector.getByLabel("Action 2 variable").selectOption("count");
  const value = inspector.getByLabel("Action 2 value");
  await value.fill("'oops'");
  await expect(inspector.getByTestId("actions-onClick").getByRole("alert")).toContainText(
    "Expected a number",
  );
  await value.fill("$state.count + 1");
  await value.press("Enter");
  await expect(inspector.getByTestId("actions-onClick").getByRole("alert")).toHaveCount(0);

  // Generated Kotlin reflects all of it.
  await expect(page.getByTestId("code-drawer")).toBeVisible(); // open by default
  await page.getByLabel("Generated file").selectOption({ label: "fitly/AppState.kt" });
  await expect(page.getByTestId("code-view")).toContainText("var count by mutableStateOf(5.0)");
  await page.getByLabel("Generated file").selectOption({ label: "screens/HomeScreen.kt" });
  await expect(page.getByTestId("code-view")).toContainText("fmt(AppState.count)");
  await expect(page.getByTestId("code-view")).toContainText(
    "AppState.count = (AppState.count + 1.0)",
  );

  // Removing the action and the variable is undoable, and lint flags a dangling reference.
  await inspector.getByRole("button", { name: "Remove action 2" }).click();
  await page.getByRole("tab", { name: "State" }).click();
  await panel.getByRole("button", { name: "Delete count" }).click();
  await expect(page.locator(".lint")).toContainText("Greeting.text");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(panel.getByTestId("var-count")).toBeVisible();
  await expect(page.locator(".lint")).not.toContainText("Greeting.text");
});
