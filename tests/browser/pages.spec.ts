import { expect, test, type Page } from "@playwright/test";
import { eq, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { person, savedSession } from "../steps/people";

/*
 * TEST-83: every page can be read and used on a computer and on a phone, and says what is
 * going on while it is loading, when there is nothing to show, and when something fails.
 */

async function expectToFit(page: Page) {
  const { content, screen } = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
  }));
  expect(content, "nothing sticks out sideways").toBeLessThanOrEqual(screen);

  // Big enough for a finger.
  for (const control of await page.locator("a:visible, button:visible, input:visible").all()) {
    const box = await control.boundingBox();
    expect(box!.height, await control.innerText()).toBeGreaterThanOrEqual(32);
  }
}

/**
 * Changes the database right after proxy.ts has checked the session, so that only the page itself
 * fails or is slow. A trigger on the sessions table makes the change when proxy.ts extends the
 * session. For that, the first statement makes the last visit look an hour older.
 */
async function changeAfterSessionCheck({
  change,
  undo,
  during,
}: {
  change: string;
  undo: string;
  during: () => Promise<void>;
}) {
  await db.execute(
    sql.raw(`
      update sessions set expires_at = expires_at - interval '1 hour';
      create function change_database() returns trigger language plpgsql as $$ begin ${change} return null; end $$;
      create trigger change_database after update on sessions for each statement execute function change_database();
    `),
  );
  try {
    await during();
  } finally {
    await db.execute(
      sql.raw(`drop trigger change_database on sessions; drop function change_database; ${undo}`),
    );
  }
}

test.describe("signed out", () => {
  test("the landing page leads to the sign-in and sign-up pages", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Someone on campus is going your way.");
    await expectToFit(page);

    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page).toHaveTitle("Sign in · CampusRide");
    await expectToFit(page);

    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page).toHaveTitle("Sign up · CampusRide");
    await expectToFit(page);
  });
});

test.describe("signed in", () => {
  test.use({ storageState: savedSession("Priya") });

  test("the profile, with and without a phone number", async ({ page }) => {
    const priya = person("Priya");
    await page.goto("/profile");
    await expect(page.getByText(priya.phone)).toBeVisible();
    await expect(page).toHaveTitle("Profile · CampusRide");
    await expect(page.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    await expectToFit(page);

    await db.update(users).set({ phone: null }).where(eq(users.id, priya.id));
    try {
      await page.reload();
      await expect(page.getByText("Not added yet")).toBeVisible();
    } finally {
      await db.update(users).set({ phone: priya.phone }).where(eq(users.id, priya.id));
    }
  });

  test("an unknown address says so and leads back", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response!.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expectToFit(page);

    await page.getByRole("link", { name: "Go to your profile" }).click();
    await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  });

  test("a page that takes long says that it is loading", async ({ page }) => {
    await changeAfterSessionCheck({
      change: "alter table users rename to all_users; create view users as select all_users.* from all_users, pg_sleep(1.5);",
      undo: "drop view users; alter table all_users rename to users;",
      async during() {
        await page.goto("/profile", { waitUntil: "commit" });
        await expect(page.getByText("Loading…")).toBeVisible();
        await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
        await expect(page.getByText("Loading…")).toBeHidden();
      },
    });
  });

  test("a page that fails says so, and Try again brings it back", async ({ page }) => {
    await changeAfterSessionCheck({
      change: "alter table users rename to hidden_users;",
      undo: "alter table hidden_users rename to users;",
      async during() {
        await page.goto("/profile");
        await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
        await expectToFit(page);
      },
    });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  });

  test("while the database cannot be reached, every page says so, and Try again brings it back", async ({ page }) => {
    await db.execute(sql`alter table sessions rename to hidden_sessions`);
    try {
      const response = await page.goto("/profile");
      expect(response!.status()).toBe(503);
      await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
      await expectToFit(page);
      expect((await page.request.get("/api/profile")).status()).toBe(503);

      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Someone on campus is going your way.");
      await page.goBack();
    } finally {
      await db.execute(sql`alter table hidden_sessions rename to sessions`);
    }
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
    await expect(page).toHaveURL("/profile");
  });
});
