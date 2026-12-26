import { expect, test } from "@playwright/test";
import { person, savedSession } from "../steps/people";
import { signIn } from "../steps/sign-in";

// Signs in once and keeps the session, so that the other tests can start signed in.
for (const name of ["Priya", "Rohan", "Ananya", "Meera", "Karthik", "Divya"]) {
  test(`${name} signs in`, async ({ page }) => {
    await page.goto("/sign-in");
    await signIn(page, person(name));
    await expect(page.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
    await page.context().storageState({ path: savedSession(name) });
  });
}
