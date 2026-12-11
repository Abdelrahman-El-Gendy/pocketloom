import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("data: add a collection, bind a list to it, rows repeat, generated Kotlin follows", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Data" }).click();
  const panel = page.getByTestId("data-panel");

  // Names follow the same rules as variables.
  await panel.getByLabel("Collection name").fill("class");
  await expect(panel.getByRole("status")).toContainText("reserved");
  await expect(panel.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await panel.getByLabel("Collection name").fill("tasks");
  await panel.getByRole("button", { name: "Add", exact: true }).click();
  const tasks = panel.getByTestId("collection-tasks");
  await expect(tasks).toBeVisible();

  // A second field and two more rows.
  await tasks.getByLabel("New field of tasks").fill("points");
  await tasks.getByLabel("Kind of new field in tasks").selectOption("number");
  await tasks.getByRole("button", { name: "Add field" }).click();
  await tasks.getByRole("button", { name: "Add row" }).click();
  await tasks.getByRole("button", { name: "Add row" }).click();
  await tasks.getByLabel("tasks row 1 points").fill("3");
  await tasks.getByLabel("tasks row 1 points").press("Enter");
  await tasks.getByLabel("tasks row 2 title").fill("Stretch");
  await tasks.getByLabel("tasks row 2 title").press("Enter");
  await tasks.getByLabel("tasks row 3 title").fill("Run");
  await tasks.getByLabel("tasks row 3 title").press("Enter");
  // A number cell rejects text and reverts.
  await tasks.getByLabel("tasks row 2 points").fill("abc");
  await tasks.getByLabel("tasks row 2 points").press("Enter");
  await expect(tasks.getByLabel("tasks row 2 points")).toHaveValue("0");

  // Put a List on the screen and drop a Text inside it.
  await frame(page).getByText("Start workout").click();
  await page.locator('[data-palette-type="List"]').click();
  const list = frame(page).locator('[data-node-type="List"]');
  await expect(list).toBeVisible();
  const inspector = page.getByTestId("inspector");
  await inspector.getByLabel("Data source").selectOption("tasks");
  await page.locator('[data-palette-type="Text"]').dragTo(list, { targetPosition: { x: 5, y: 5 } });
  await expect(inspector).toContainText("Text");
  // The template reads the row: $item is offered here, and the preview shows the first row.
  const text = inspector.getByLabel("Text", { exact: true });
  // biome-ignore lint/suspicious/noTemplateCurlyInString: expression syntax, not a JS template
  await text.fill("=`${$item.title} (${$item.points})`");
  await expect(inspector.getByTestId("binding-preview")).toHaveText("= First item (3)");
  await expect(inspector.getByRole("alert")).toHaveCount(0);
  await expect(frame(page).getByText("First item (3)")).toBeVisible();
  await expect(frame(page).getByText("Stretch (0)")).toBeVisible();
  await expect(frame(page).getByText("Run (0)")).toBeVisible();

  // $item is not available outside a list.
  await frame(page).getByText("Welcome back!").click();
  await inspector.getByLabel("Text", { exact: true }).fill("=$item.title");
  await expect(inspector.getByRole("alert")).toBeVisible();
  await inspector.getByLabel("Text", { exact: true }).fill("Welcome back!");

  // Generated Kotlin has the data and the items block.
  await page.getByLabel("Generated file").selectOption({ label: "fitly/MockData.kt" });
  await expect(page.getByTestId("code-view")).toContainText("data class TasksRow(");
  await expect(page.getByTestId("code-view")).toContainText(
    'TasksRow(title = "Stretch", points = 0.0)',
  );
  await page.getByLabel("Generated file").selectOption({ label: "screens/HomeScreen.kt" });
  await expect(page.getByTestId("code-view")).toContainText("items(MockData.tasks) { item ->");

  // Renaming keeps the list pointed at it; deleting clears the source and lint flags the empty list.
  await page.getByRole("tab", { name: "Data" }).click();
  const name = tasks.getByLabel("Name of tasks");
  await name.fill("chores");
  await name.press("Enter");
  await expect(panel.getByTestId("collection-chores")).toBeVisible();
  await expect(frame(page).getByText("Stretch (0)")).toBeVisible();
  await panel.getByRole("button", { name: "Delete chores", exact: true }).click();
  await expect(frame(page).getByText("Stretch (0)")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(frame(page).getByText("Stretch (0)")).toBeVisible();
});
