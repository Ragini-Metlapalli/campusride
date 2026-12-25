import { expect, test } from "@playwright/test";
import { auth } from "@/server/auth";
import { person, savedSession } from "../steps/people";

const priya = person("Priya");
test.use({ storageState: savedSession("Priya") });

test("the profile shows the name, the email address, and the phone number", async ({ page }) => {
  await page.goto("/profile");
  for (const text of [priya.name, priya.email, priya.phone]) await expect(page.getByText(text)).toBeVisible();
});

test("TEST-6: the page offers no way to change the profile", async ({ page }) => {
  await page.goto("/profile");
  const main = page.getByRole("main");
  await expect(main.getByText("these details can’t be edited")).toBeVisible();
  for (const role of ["textbox", "button", "link"] as const) await expect(main.getByRole(role)).toHaveCount(0);
});

test("TEST-6: the API has no way to change an account", async ({ page, request }) => {
  // Everything that Better Auth can do, except what signing up, in, and out needs.
  const open = ["/sign-up/email", "/sign-in/email", "/sign-out"];
  const endpoints = Object.values(auth.api).map(({ path, options }) => ({ path, method: options.method }));
  const closed = endpoints.filter(({ path }) => path && !open.includes(path));
  expect(closed.map(({ path }) => path)).toEqual(
    expect.arrayContaining(["/update-user", "/change-password", "/change-email", "/delete-user"]),
  );

  const data = { name: "Changed", newEmail: "changed@campusride.example", newPassword: "changed-password", currentPassword: priya.password };
  for (const { path, method } of closed) {
    for (const each of [method].flat()) {
      const response = await request.fetch(`/api/auth${path}`, { method: each, ...(each === "GET" ? {} : { data }) });
      expect(response.status(), `${each} ${path}`).toBe(404);
    }
  }

  await page.goto("/profile");
  await expect(page.getByText(priya.name)).toBeVisible();
  await expect(page.getByText(priya.email)).toBeVisible();
});

test("requests from another website are refused", async ({ request }) => {
  const headers = { origin: "https://evil.example" };
  expect((await request.post("/api/auth/sign-out", { headers, data: {} })).status()).toBe(403);
  expect((await request.post("/api/auth/sign-in/email", { headers, data: priya })).status()).toBe(403);
});
