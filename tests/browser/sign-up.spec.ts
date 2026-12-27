import { expect, test } from "@playwright/test";
import { person } from "../steps/people";
import { signIn, signOut, signUp } from "../steps/sign-in";

const kiran = { name: "Kiran Das", email: "kiran@campusride.example", password: "made-up-password" };

test("TEST-96: a student signs up, signs out, and signs in again", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sign up" }).click();
  await signUp(page, kiran);
  await expect(page.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await expect(page.getByText(kiran.name)).toBeVisible();
  await expect(page.getByText(kiran.email)).toBeVisible();
  await expect(page.getByText(/^0\d{9}$/)).toBeVisible();

  await signOut(page);
  await page.getByRole("link", { name: "Sign in" }).click();
  await signIn(page, kiran);
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByText(kiran.name)).toBeVisible();
});

test("TEST-96: an email that is taken leads to signing in, and the form keeps what was typed", async ({ page }) => {
  await page.goto("/profile?from=link");
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, { ...kiran, email: person("Rohan").email });
  await expect(page.getByText("There’s already an account with this email. Sign in instead, or use a different email.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue(kiran.name);
  await expect(page.getByLabel("Password")).toHaveValue(kiran.password);

  // After both forms, the student still arrives at the page they first asked for.
  await page.getByRole("link", { name: "Sign in" }).click();
  await signIn(page, person("Rohan"));
  await expect(page.getByText(person("Rohan").name)).toBeVisible();
  await expect(page).toHaveURL("/profile?from=link");
});

test("a password that is too long is refused, not cut off without a word", async ({ page }) => {
  await page.goto("/sign-up");
  await signUp(page, { ...kiran, email: "long@campusride.example", password: "p".repeat(150) });
  await expect(page.getByText("Please use a password with up to 128 characters.")).toBeVisible();
});

test("TEST-96: the page itself does not send a form that is incomplete", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => request.method() === "POST" && sent.push(request.url()));
  await page.goto("/sign-up");
  for (const wrong of [{ name: "" }, { email: "kiran" }, { password: "1234567" }]) {
    await signUp(page, { ...kiran, ...wrong });
    await expect(page.locator("input:invalid")).toHaveCount(1);
  }
  expect(sent).toEqual([]);
});
