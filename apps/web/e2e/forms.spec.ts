import { expect, test } from "@playwright/test";

const frame = (page: import("@playwright/test").Page) => page.getByTestId("device-frame").first();

test("forms: build a signup form, see the checks in the simulator, submit only when valid", async ({
  page,
}) => {
  await page.goto("/");
  const inspector = page.getByTestId("inspector");
  const add = (type: string) => page.locator(`[data-palette-type="${type}"]`).click();

  await frame(page).getByText("Start workout").click();
  await add("Form");
  await inspector.getByLabel("Form name").fill("signup");

  await add("TextField");
  await inspector.getByLabel("Placeholder").fill("Email");
  await inspector.getByLabel("Field name").fill("email");
  await inspector.getByLabel("Required").check();
  await inspector.getByLabel("Must be an email").check();

  await add("TextField");
  await inspector.getByLabel("Placeholder").fill("Password");
  await inspector.getByLabel("Field name").fill("password");
  await inspector.getByLabel("Keyboard").selectOption("password");
  await inspector.getByLabel("Min length").fill("8");

  await add("TextField");
  await inspector.getByLabel("Placeholder").fill("Repeat password");
  await inspector.getByLabel("Field name").fill("confirm");
  await inspector.getByLabel("Keyboard").selectOption("password");
  await inspector
    .getByLabel("Rule", { exact: true })
    .fill("$form.signup.confirm == $form.signup.password");
  await inspector.getByLabel("Rule error text").fill("Passwords do not match");

  await add("Button");
  await inspector.getByLabel("Label").fill("Sign up");
  await inspector.getByLabel("Submits the form").check();

  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Run" }).click();
  const sim = page.getByTestId("simulator");
  const phone = sim.getByTestId("device-frame");
  const email = phone.getByLabel("Email");
  const password = phone.getByLabel("Password", { exact: true });
  const confirm = phone.getByLabel("Repeat password");
  const submit = phone.getByRole("button", { name: "Sign up" });

  // Nothing is shown until someone types; the button waits for a valid form.
  await expect(phone.getByTestId("field-error")).toHaveCount(0);
  await expect(submit).toBeDisabled();

  await email.fill("not-an-email");
  await expect(phone.getByTestId("field-error")).toHaveText("Enter a valid email address");
  await email.fill("ana@example.com");
  await expect(phone.getByTestId("field-error")).toHaveCount(0);

  await password.fill("short");
  await expect(phone.getByTestId("field-error")).toHaveText("At least 8 characters");
  await password.fill("hunter22!");
  await confirm.fill("hunter22");
  await expect(phone.getByTestId("field-error")).toHaveText("Passwords do not match");
  await expect(submit).toBeDisabled();

  await confirm.fill("hunter22!");
  await expect(phone.getByTestId("field-error")).toHaveCount(0);
  await expect(submit).toBeEnabled();
  await submit.click();
  const log = sim.getByTestId("sim-log");
  await expect(log).toContainText("signup: submitted");
  // The log never shows a password.
  await expect(log).not.toContainText("hunter22");
});
