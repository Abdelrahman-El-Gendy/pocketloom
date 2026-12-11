import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("export: the ZIP is a valid archive with the generated project", async ({ page }) => {
  await page.goto("/");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export ZIP" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Fitly.zip");
  const file = join(mkdtempSync(join(tmpdir(), "plzip-")), "Fitly.zip");
  await download.saveAs(file);
  // unzip -t checks every CRC; a corrupt archive would fail here.
  expect(execFileSync("unzip", ["-tq", file]).toString()).toContain("No errors");
  const list = execFileSync("unzip", ["-Z1", file]).toString().split("\n");
  for (const must of ["settings.gradle.kts", "androidApp/build.gradle.kts", "README.md"])
    expect(list).toContain(must);
  expect(list.some((n) => n.endsWith("screens/HomeScreen.kt"))).toBe(true);
  await expect(page.getByRole("button", { name: /Exported Fitly\.zip/ })).toBeVisible();
});
