import type { Page } from "@playwright/test";
import type { Person } from "./people";

/** Fills in and sends the form. The page can be the sign-in page or any page that leads there. */
export async function signIn(page: Page, { email, password }: Pick<Person, "email" | "password">) {
  const button = page.getByRole("button", { name: "Sign in" });
  // The sign-up form has the same fields, so first make sure that this is the right one.
  await button.waitFor();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await button.click();
}

/** The same for the sign-up form. */
export async function signUp(page: Page, { name, email, password }: { name: string; email: string; password: string }) {
  // Only the sign-up form has a Name field, so this also waits until that form is shown.
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/");
}
