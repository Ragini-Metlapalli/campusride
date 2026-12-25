import { expect, test } from "@playwright/test";
import { person, savedSession } from "../steps/people";
import { signIn } from "../steps/sign-in";

// Signs in once and keeps the session, so that the other tests can start signed in.
test("Priya signs in", async ({ page }) => {
  await page.goto("/sign-in");
  await signIn(page, person("Priya"));
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await page.context().storageState({ path: savedSession("Priya") });
});
