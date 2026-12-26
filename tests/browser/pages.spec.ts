import { expect, test, type Page } from "@playwright/test";
import { eq, sql } from "drizzle-orm";
import { findCommonPlaces } from "@/rules/common-places";
import { groupPath, NEW_GROUP_PATH, NOTIFICATIONS_PATH, SEARCH_PATH, TRIPS_PATH } from "@/rules/paths";
import { day, toIndianTime } from "@/rules/time";
import { editPath, withTrip } from "@/rules/trip-address";
import { db } from "@/server/db";
import { requests, users } from "@/server/db/schema";
import { createGroup, joinGroup } from "@/server/groups";
import { rejectRequest } from "@/server/requests";
import { settings } from "@/settings";
import { dateIn, join, openResults, resetGroups, tripAt, tripTomorrow } from "../steps/groups";
import { person, savedSession } from "../steps/people";
import { clickMap, showEmptyMap } from "../steps/places";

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
  expect(await overlapping(page), "nothing lies on top of something else").toEqual([]);
  expect(await cutOff(page), "every hint in a field can be read to its end").toEqual([]);
  // The header has the least room of all. A second line would make the button higher.
  for (const signOut of await page.getByRole("button", { name: "Sign out" }).all()) {
    expect((await signOut.boundingBox())!.height, "the button in the header has one line").toBe(44);
  }

  // Big enough for a finger, apart from the small print with the credits on a map. The circle of a
  // radio button is hidden, and its label is what people press.
  const controls =
    "a:not(.maplibregl-ctrl-attrib a):visible, button:visible, summary:visible, label:has([type=radio]), input:not([type=radio]):visible";
  for (const control of await page.locator(controls).all()) {
    const box = await control.boundingBox();
    expect(box!.height, await control.innerText()).toBeGreaterThanOrEqual(32);
  }
}

/** The hints in empty fields that are longer than their field. */
function cutOff(page: Page) {
  return page.evaluate(() => {
    const pen = document.createElement("canvas").getContext("2d")!;
    return [...document.querySelectorAll<HTMLInputElement>("input[placeholder]")].flatMap((field) => {
      const { font, paddingLeft, paddingRight } = getComputedStyle(field);
      pen.font = font;
      const room = field.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      return field.clientWidth > 0 && pen.measureText(field.placeholder).width > room ? field.placeholder : [];
    });
  });
}

/** Texts, icons, and controls that lie on top of each other, so that nobody can read them. */
function overlapping(page: Page) {
  return page.evaluate(() => {
    const isShown = (element: Element) =>
      element.checkVisibility({ visibilityProperty: true }) && !element.closest(".sr-only, .pin-map *");
    const items: { name: string; owner: Element; left: number; right: number; top: number; bottom: number }[] = [];
    function add(name: string, owner: Element, box: DOMRect, margin: number) {
      items.push({ name, owner, left: box.left + 1, right: box.right - 1, top: box.top + margin, bottom: box.bottom - margin });
    }

    const texts = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { currentNode: node } = texts;
      if (!node.textContent!.trim() || !isShown(node.parentElement!)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // The lines of a heading are close together, so a little less than the full height counts.
      for (const line of range.getClientRects()) add(node.textContent!, node.parentElement!, line, line.height / 5);
    }
    // An empty "span" is a shape, such as the circles and dots of a route.
    const others = "main svg, main .pin-map, main a, main button, main summary, main input:not([type=radio]), main span:empty";
    for (const element of document.querySelectorAll(others)) {
      if (isShown(element)) add(element.outerHTML, element, element.getBoundingClientRect(), 1);
    }

    return items.flatMap((one, index) =>
      items
        .slice(index + 1)
        .filter((other) => one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom)
        .filter((other) => !one.owner.contains(other.owner) && !other.owner.contains(one.owner))
        // The button that clears a field lies in the field on purpose.
        .filter((other) => !one.owner.closest(".relative")?.contains(other.owner))
        .map((other) => `${one.name.slice(0, 50)} | ${other.name.slice(0, 50)}`),
    );
  });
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
  test.beforeEach(({ page }) => showEmptyMap(page));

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

  test("the trip form, the results, and a search that finds nothing", async ({ page }) => {
    await resetGroups();
    await page.goto("/search");
    await expect(page.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
    await expect(page).toHaveTitle("Find a ride · CampusRide");
    await expect(page.getByRole("link", { name: "Find a ride" })).toHaveAttribute("aria-current", "page");
    await expectToFit(page);

    // The map is large, so the results do without it until someone opens the form.
    const parts: string[] = [];
    page.on("request", (request) => parts.push(request.url()));
    await openResults(page);
    await expect(page.getByRole("heading", { name: "3 groups going your way" })).toBeVisible();
    await expect(page).toHaveTitle("Groups to Kempegowda International Airport · CampusRide");
    await expectToFit(page);
    expect(parts.filter((url) => url.includes("openfreemap"))).toEqual([]);
    await page.getByText("Change", { exact: true }).click();
    await expect(page.getByLabel("Time")).toHaveValue("23:45");
    await expect.poll(() => parts.some((url) => url.includes("openfreemap"))).toBe(true);
    await expectToFit(page);

    await openResults(page, { departure: { date: dateIn(30), time: "10:00" } });
    await expect(page.getByRole("heading", { name: "No open groups for this trip yet" })).toBeVisible();
    await expectToFit(page);

    // The form has a title of its own, also when it already knows the trip.
    await page.goto(editPath(tripTomorrow()));
    await expect(page.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
    await expect(page).toHaveTitle("Find a ride · CampusRide");
  });

  test("the form for a new group", async ({ page }) => {
    await page.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
    await expect(page.getByRole("heading", { name: "Start a group" })).toBeVisible();
    await expect(page).toHaveTitle("Start a group · CampusRide");
    await expectToFit(page);
    // Also on a very small phone, after the spot has been moved.
    await page.setViewportSize({ width: 320, height: 700 });
    await page.getByRole("button", { name: "Change" }).click();
    await clickMap(page, "IIIT Bangalore", 50, 20);
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText(/ from campus$/)).toBeVisible();
    await expectToFit(page);
    // Without a search, it leads to one first.
    await page.goto(NEW_GROUP_PATH);
    await expect(page).toHaveURL("/search");
  });

  test("a group from the outside, as a member, when it is full, and when it has left", async ({ page }) => {
    await resetGroups();
    const pages = [
      ["demo-airport-last-seat", "1 seat left"],
      ["demo-yesvantpur-full", "This cab is full"],
      ["demo-last-week", "That was your ride"],
    ] as const;
    for (const [id, text] of pages) {
      await page.goto(groupPath(id));
      await expect(page.getByText(text)).toBeVisible();
      await expectToFit(page);
    }
    await page.goto(groupPath("demo-airport-last-seat"));
    await expect(page).toHaveTitle("Cab to Kempegowda International Airport · CampusRide");
    await join(page);
    await expect(page.getByRole("link", { name: /^Chat with/ })).toHaveCount(3);
    await expectToFit(page);

    await page.goto(groupPath("no-such-group"));
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(1);
  });

  test("My trips, with and without any", async ({ page, browser }) => {
    await resetGroups();
    await page.goto("/trips");
    await expect(page.getByRole("heading", { name: "My trips" })).toBeVisible();
    await expect(page).toHaveTitle("My trips · CampusRide");
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await expectToFit(page);

    const ananya = await browser.newContext({ storageState: savedSession("Ananya") });
    const other = await ananya.newPage();
    await other.goto("/trips");
    await expect(other.getByRole("heading", { name: "No trips yet" })).toBeVisible();
    await expectToFit(other);
    await ananya.close();
  });

  test("asking to join, the answer of the organiser, and the notifications", async ({ page, browser }) => {
    await resetGroups();
    await page.goto(groupPath("demo-station-early"));
    await expect(page.getByRole("button", { name: "Request to join" })).toBeVisible();
    await expectToFit(page);
    await page.getByRole("button", { name: "Request to join" }).click();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
    await expectToFit(page);
    await page.goto(TRIPS_PATH);
    await expect(page.getByText(/^Waiting for a reply until/)).toBeVisible();
    await expectToFit(page);

    const karthik = await (await browser.newContext({ storageState: savedSession("Karthik") })).newPage();
    await showEmptyMap(karthik);
    await karthik.goto(groupPath("demo-station-early"));
    await expect(karthik.getByRole("button", { name: /^Accept/ })).toHaveCount(2);
    await expectToFit(karthik);
    await karthik.goto(NOTIFICATIONS_PATH);
    await expect(karthik.getByRole("heading", { name: "Notifications" })).toBeVisible();
    await expect(karthik).toHaveTitle("Notifications · CampusRide");
    await expectToFit(karthik);
    await karthik.context().close();

    const ananya = await (await browser.newContext({ storageState: savedSession("Ananya") })).newPage();
    await ananya.goto(NOTIFICATIONS_PATH);
    await expect(ananya.getByRole("heading", { name: "Nothing new yet" })).toBeVisible();
    await expectToFit(ananya);
    await ananya.context().close();
  });

  test("nothing overlaps or sticks out at any width, also with a very long name", async ({ page }) => {
    await resetGroups();
    const longName = "https://maps.example/".padEnd(settings.text.maxPlaceName, "a");
    // The longest name that someone can sign up with. Its first letter needs two characters.
    const [meera, errors] = [person("Meera"), [] as string[]];
    await db.update(users).set({ name: `𝓜${"e".repeat(settings.signUp.maxNameLength - 2)}` }).where(eq(users.id, meera.id));
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (entry) => entry.type() === "error" && errors.push(entry.text()));
    const trip = { ...tripAt(40 * day), place: { ...tripAt(0).place, name: longName } };
    const id = await createGroup(person("Meera").id, { ...trip, seats: 6, fare: 12_345 });
    const sameTrip = withTrip(SEARCH_PATH, { ...tripTomorrow(), departure: toIndianTime(trip.departsAt) });
    const addresses = [
      [groupPath(id), `Cab to ${longName}`],
      [withTrip(SEARCH_PATH, tripTomorrow()), "3 groups going your way"],
      [sameTrip, "1 group going your way"],
      [SEARCH_PATH, "Where are you going?"],
      [withTrip(NEW_GROUP_PATH, tripTomorrow()), "Start a group"],
      [TRIPS_PATH, "My trips"],
      [groupPath("demo-station-early"), "Cab to KSR Bengaluru Railway Station"],
      [withTrip(SEARCH_PATH, { ...tripTomorrow(), place: findCommonPlaces("ksr")[0]!, departure: { date: dateIn(2), time: "18:00" } }), "3 groups going your way"],
    ] as const;
    async function expectToFitEverywhere(what: string) {
      for (const width of [320, 360, 640, 768, 1280]) {
        await page.setViewportSize({ width, height: 700 });
        await test.step(`${what.slice(0, 40)} at ${width} pixels`, () => expectToFit(page));
      }
    }
    for (const [address, heading] of addresses) {
      await page.goto(address);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expectToFitEverywhere(address);
    }
    // The same name in the results of someone who is in that group.
    await joinGroup(person("Priya").id, id);
    await page.goto(sameTrip);
    await expect(page.getByText("You already have a ride for this trip.")).toBeVisible();
    await expectToFit(page);
    // Now Priya sees who is in, too.
    await page.goto(groupPath(id));
    await expect(page.getByText("𝓜", { exact: true })).toBeVisible();
    await expectToFit(page);
    // Whoever asks reads the name of the organiser in every step.
    const asked = await createGroup(meera.id, { ...tripAt(20 * day), joining: "approval", seats: 4 });
    await page.goto(groupPath(asked));
    for (const step of ["Request to join", "Cancel request"]) {
      await expect(page.getByRole("button", { name: step })).toBeVisible();
      await expectToFitEverywhere(step);
      if (step === "Request to join") await page.getByRole("button", { name: step }).click();
    }
    const [request] = await db.select().from(requests).where(eq(requests.groupId, asked));
    await rejectRequest(meera.id, String(request!.id));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Not this time" })).toBeVisible();
    await expectToFitEverywhere("After a no");
    await page.goto(NOTIFICATIONS_PATH);
    await expect(page.getByText("declined your request")).toBeVisible();
    await expectToFitEverywhere("Notifications");
    expect(errors).toEqual([]);
    await db.update(users).set({ name: meera.name }).where(eq(users.id, meera.id));
  });

  test("in the header, nothing lies on top of something else on the smallest phone, also while signing out", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/profile");
    const signOut = page.getByRole("button", { name: "Sign out" });
    const parts = [page.getByRole("link", { name: "CampusRide" }), page.getByRole("link", { name: /^Notifications/ }), signOut];
    async function expectInOrder(when: string) {
      const boxes = await Promise.all(parts.map(async (part) => (await part.boundingBox())!));
      expect(boxes[0]!.x + boxes[0]!.width, when).toBeLessThanOrEqual(boxes[1]!.x);
      expect(boxes[1]!.x + boxes[1]!.width, when).toBeLessThanOrEqual(boxes[2]!.x);
    }
    await expectInOrder("at first");
    await page.route("**/sign-out", () => {});
    await signOut.click();
    await expect(signOut).toBeDisabled();
    await expectInOrder("while signing out");
  });

  test("an unknown address says so and leads back", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response!.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expectToFit(page);

    await page.getByRole("main").getByRole("link", { name: "Find a ride" }).click();
    await expect(page.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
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
