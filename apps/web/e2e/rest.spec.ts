import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("rest: add a data source from a pasted response, bind a list, try every state, read the Kotlin", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Data" }).click();
  const panel = page.getByTestId("data-panel");

  await panel.getByLabel("Data source name").fill("class");
  await expect(panel.getByRole("status").first()).toContainText("reserved");
  await panel.getByLabel("Data source name").fill("posts");
  await panel.getByRole("button", { name: "Add data source" }).click();
  const posts = panel.getByTestId("rest-posts");
  await expect(posts).toBeVisible();

  await posts.getByLabel("Base URL of posts").fill("https://jsonplaceholder.typicode.com");
  await posts.getByLabel("Base URL of posts").press("Enter");
  await posts.getByLabel("Path of posts", { exact: true }).fill("/posts");
  await posts.getByLabel("Path of posts", { exact: true }).press("Enter");

  // A key never goes in a document: a literal is refused, a placeholder is fine.
  await posts.getByLabel("Header name for posts").fill("Authorization");
  await posts.getByLabel("Header value for posts").fill("Bearer abc");
  await expect(posts.getByRole("status")).toContainText("secret");
  await expect(posts.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await posts.getByLabel("Header value for posts").fill("{{POSTS_TOKEN}}");
  await posts.getByRole("button", { name: "Add", exact: true }).click();
  await expect(posts).toContainText("Authorization: {{POSTS_TOKEN}}");

  // Fields come from a pasted response; nonsense is explained.
  await posts.getByLabel("Sample response of posts").fill("not json");
  await posts.getByRole("button", { name: "Read fields from response" }).click();
  await expect(posts.getByRole("alert")).toContainText("not valid JSON");
  await posts
    .getByLabel("Sample response of posts")
    .fill(
      '[{"id":1,"title":"Hello loom","draft":false},{"id":2,"title":"Second post","draft":true}]',
    );
  await posts.getByRole("button", { name: "Read fields from response" }).click();
  await expect(posts).toContainText("id (number), title (string), draft (boolean)");
  await expect(posts).toContainText("2 sample rows");

  // A List on the screen reads it; the template shows a row.
  await frame(page).getByText("Start workout").click();
  await page.locator('[data-palette-type="List"]').click();
  const list = frame(page).locator('[data-node-type="List"]');
  const inspector = page.getByTestId("inspector");
  await inspector.getByLabel("Data source").selectOption("posts");
  await page.locator('[data-palette-type="Text"]').dragTo(list, { targetPosition: { x: 5, y: 5 } });
  await inspector.getByLabel("Text", { exact: true }).fill("=$item.title");
  await expect(frame(page).getByText("Hello loom")).toBeVisible();

  // Run: normal, still loading, failing, empty; offline also fails.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  const phone = sim.getByTestId("device-frame");
  await expect(phone.getByText("Hello loom")).toBeVisible();
  const pick = (v: string) => sim.getByLabel("posts response").selectOption(v);
  await pick("loading");
  await expect(phone.getByTestId("list-loading")).toHaveText("Loading…");
  await pick("error");
  await expect(phone.getByTestId("list-error")).toContainText("Could not load");
  await pick("empty");
  await expect(phone.getByTestId("list-empty")).toBeVisible();
  await pick("");
  await expect(phone.getByText("Second post")).toBeVisible();
  await sim.getByLabel("Online").uncheck();
  await expect(phone.getByTestId("list-error")).toBeVisible();
  await sim.getByLabel("Online").check();

  // The generated app fetches over HTTP and keeps the token out.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Design" }).click();
  await page.getByLabel("Generated file").selectOption({ label: "fitly/Data.kt" });
  const code = page.getByTestId("code-view");
  await expect(code).toContainText("data class PostsRow(");
  await expect(code).toContainText('client.request("https://jsonplaceholder.typicode.com/posts")');
  await expect(code).toContainText('header("Authorization", BuildSecrets.POSTS_TOKEN)');
  await expect(code).not.toContainText("Bearer");
});
