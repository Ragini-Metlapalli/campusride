import { expect, test, type Locator, type Page } from "@playwright/test";
import { sql } from "drizzle-orm";
import { noConnection } from "@/messages";
import { groupPath, NOTIFICATIONS_PATH, TRIPS_PATH } from "@/rules/paths";
import { db } from "@/server/db";
import { joinGroup } from "@/server/groups";
import { countUnread } from "@/server/notifications";
import { person, savedSession } from "../steps/people";
import { resetGroups } from "../steps/groups";
import { showEmptyMap } from "../steps/places";

/*
 * DEC-23: an open page shows what others do, by itself. Nobody should notice anything of it, apart
 * from the seats and names that change. So nothing may flicker, jump, load, or go blank.
 */

test.use({ storageState: savedSession("Meera"), viewport: { width: 1280, height: 600 } });
const lateCab = "demo-airport-after-midnight";

test.beforeEach(async ({ page }) => {
  await resetGroups();
  await showEmptyMap(page);
  // The tests decide when ten seconds have passed.
  await page.clock.install();
  await page.goto(groupPath(lateCab));
  await expect(page.locator(".pin-map canvas")).toBeVisible();
  await expect(page.getByText("Loading the map…")).toHaveCount(0);
  // Scrolling counts as a sign of life. The browser reports it a moment later, so this waits for that.
  await page.evaluate(() => {
    const reported = new Promise((resolve) => document.addEventListener("scroll", resolve, { once: true }));
    window.scrollTo(0, 150);
    return reported.then(() => undefined);
  });
});

/** Remembers how the page looks and which parts it has, and notes everything that is added or taken away. */
async function watch(page: Page) {
  await page.evaluate(() => {
    const seen = { parts: [...document.querySelectorAll("h1, h2, section, canvas, .pin-map-pin, nav")], changes: [] as string[] };
    Object.assign(window, { seen });
    new MutationObserver((records) => {
      for (const { addedNodes, removedNodes } of records) {
        for (const node of removedNodes) seen.changes.push(`gone: ${node.textContent?.slice(0, 40) || node.nodeName}`);
        for (const node of addedNodes) seen.changes.push(`new: ${node.textContent?.slice(0, 40) || node.nodeName}`);
      }
    }).observe(document.querySelector("main")!, { childList: true, subtree: true });
  });
}
const report = (page: Page) =>
  page.evaluate(() => {
    const { seen } = window as unknown as { seen: { parts: Element[]; changes: string[] } };
    return { changes: seen.changes, partsLost: seen.parts.filter((part) => !part.isConnected).length, scrolled: window.scrollY };
  });

test("on a slow connection, only the new member appears, and everything else stays in place", async ({ page }) => {
  let isLoading = false;
  await page.route(`**${groupPath(lateCab)}*`, async (route) => {
    isLoading = true;
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });
  await watch(page);
  await joinGroup(person("Priya").id, lateCab);
  await page.clock.runFor(10_000);

  await expect.poll(() => isLoading).toBe(true);
  expect(await report(page)).toEqual({ changes: [], partsLost: 0, scrolled: 150 });

  await expect(page.getByRole("main").getByText("Priya Nair")).toBeVisible();
  await expect(page.getByRole("img", { name: "3 of 4 seats taken" })).toBeVisible();
  const { changes, partsLost, scrolled } = await report(page);
  // Her entry in the list, and the symbol in her seat.
  expect(changes.filter((change) => !/Priya Nair|svg/.test(change))).toEqual([]);
  expect([partsLost, scrolled]).toEqual([0, 150]);
});

test("without a connection, the page stays as it is, says so, and catches up afterwards", async ({ context, page }) => {
  await watch(page);
  await context.setOffline(true);
  await expect(page.getByText("You’re offline. We’ll update when you’re back.")).toBeVisible();
  await joinGroup(person("Priya").id, lateCab);
  await page.clock.runFor(35_000);
  expect(await report(page)).toEqual({ changes: [], partsLost: 0, scrolled: 150 });

  await context.setOffline(false);
  await page.clock.runFor(4_000);
  await expect(page.getByText("You’re offline.")).toBeHidden();
  await page.clock.runFor(10_000);
  await expect(page.getByRole("main").getByText("Priya Nair")).toBeVisible();
  expect(await report(page)).toMatchObject({ partsLost: 0, scrolled: 150 });
});

test("when a single update gets lost on a weak connection, nobody notices, and the next one arrives", async ({ page }) => {
  await watch(page);
  const address = `**${groupPath(lateCab)}*`;
  await page.route(address, (route) => route.abort("connectionreset"));
  await joinGroup(person("Priya").id, lateCab);
  await page.clock.runFor(10_000);
  await page.waitForTimeout(500);
  expect(await report(page)).toEqual({ changes: [], partsLost: 0, scrolled: 150 });
  await expect(page.getByRole("img", { name: "Pin", exact: true })).toBeVisible();

  await page.unroute(address);
  await page.clock.runFor(15_000);
  await expect(page.getByRole("main").getByText("Priya Nair")).toBeVisible();
  expect(await report(page)).toMatchObject({ partsLost: 0, scrolled: 150 });
});

test("the notice about the connection does not flash because of one lost request", async ({ page }) => {
  const notice = page.getByText("You’re offline.");
  const address = `**${groupPath(lateCab)}*`;
  await page.route(address, (route) => route.abort("connectionreset"));
  const lost = page.waitForEvent("requestfailed");
  await page.clock.runFor(10_000);
  await lost;
  await page.unroute(address);
  for (let look = 0; look < 12; look++) {
    expect(await notice.isVisible(), `look ${look}`).toBe(false);
    await page.waitForTimeout(50);
    await page.clock.runFor(50);
  }
});

test("on a very slow connection, updates do not keep someone from joining", async ({ page }) => {
  await page.goto(groupPath("demo-airport-second-night"));
  const button = page.getByRole("button", { name: "Join this ride" });
  await expect(button).toBeEnabled();
  // Every page takes longer than the time between two updates.
  await page.route(`**${groupPath("demo-airport-second-night")}*`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    await route.continue();
  });
  await button.click();
  for (let round = 0; round < 8; round++) {
    await page.clock.runFor(10_000);
    await page.waitForTimeout(500);
  }
  await expect(page.getByRole("heading", { name: "You’re in!" })).toBeVisible({ timeout: 100 });
});

test("My trips and the notifications update themselves as well, also when there was nothing in them", async ({ browser, page }) => {
  await page.goto(TRIPS_PATH);
  await expect(page.getByRole("img", { name: "2 of 4 seats taken" })).toBeVisible();
  await joinGroup(person("Priya").id, lateCab);
  await page.clock.runFor(10_000);
  await expect(page.getByRole("img", { name: "3 of 4 seats taken" })).toBeVisible();

  const context = await browser.newContext({ storageState: savedSession("Ananya") });
  const [trips, news] = [await context.newPage(), await context.newPage()];
  for (const each of [trips, news]) await each.clock.install();
  await trips.goto(TRIPS_PATH);
  await news.goto(NOTIFICATIONS_PATH);
  await expect(trips.getByRole("heading", { name: "No trips yet" })).toBeVisible();
  await expect(news.getByRole("heading", { name: "No notifications yet" })).toBeVisible();
  await joinGroup(person("Ananya").id, lateCab);
  for (const each of [trips, news]) await each.clock.runFor(10_000);
  await expect(trips.getByRole("listitem")).toContainText("12:30 am");
  await expect(news.getByRole("listitem")).toContainText("You’re in!");
  await context.close();
});

test("questions and updates that never get an answer do not stop the later ones for good", async ({ page }) => {
  const lost = new Set<string>();
  for (const address of ["/api/alive", "/api/notifications/unread", groupPath(lateCab)]) {
    // Only the first one of each kind gets no answer.
    await page.route(`**${address}*`, (route) => (lost.has(address) ? route.continue() : void lost.add(address)));
  }
  const unread = await countUnread(person("Meera").id);
  await page.clock.runFor(10_000);
  await expect.poll(() => lost.size).toBe(2);
  await joinGroup(person("Priya").id, lateCab);
  await page.clock.runFor(70_000);
  await expect(page.getByRole("link", { name: `Notifications, ${unread + 1} new` })).toBeVisible();
  await expect.poll(() => lost.size).toBe(3);
  await page.clock.runFor(70_000);
  await expect(page.getByRole("main").getByText("Priya Nair")).toBeVisible();
});

test("the number at the bell changes together with the page", async ({ page }) => {
  const unread = await countUnread(person("Meera").id);
  await page.goto(groupPath("demo-airport-second-night"));
  await page.getByRole("button", { name: "Join this ride" }).click();
  await expect(page.getByRole("heading", { name: "You’re in!" })).toBeVisible();
  // The bell itself would only ask after ten seconds.
  await expect(page.getByRole("link", { name: `Notifications, ${unread + 1} new` })).toBeVisible({ timeout: 2_000 });
});

test("while the site has a problem, the open page stays, and updates go on afterwards", async ({ page }) => {
  await watch(page);
  await page.route("**/api/alive", (route) => route.fulfill({ status: 503, json: {} }));
  await joinGroup(person("Priya").id, lateCab);
  await page.clock.runFor(30_000);
  expect(await report(page)).toEqual({ changes: [], partsLost: 0, scrolled: 150 });

  await page.unroute("**/api/alive");
  await page.clock.runFor(10_000);
  await expect(page.getByRole("main").getByText("Priya Nair")).toBeVisible();
});

test("a forgotten page stops asking after ten minutes, and is up to date at once when someone is back", async ({ page }) => {
  // Counted in the page itself, where every question gets an answer at once. In the fast-forward of this
  // test, the real answers would take longer than ten seconds. "503" means that there is nothing to update.
  await page.evaluate(() => {
    const { fetch } = window;
    const counter = Object.assign(window, { asked: 0, isForgotten: true });
    window.fetch = async (...values) => {
      if (/^\/api\/(alive|notifications\/unread)$/.test(String(values[0]))) {
        counter.asked++;
        if (counter.isForgotten) return new Response(null, { status: 503 });
      }
      return fetch(...values);
    };
  });
  const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked);
  // The page and the bell, every ten seconds.
  await page.clock.runFor(10 * 60_000);
  expect(await asked()).toBe(2 * 60);
  await page.clock.runFor(20 * 60_000);
  expect(await asked()).toBe(2 * 60);

  await joinGroup(person("Priya").id, lateCab);
  await page.evaluate(() => Object.assign(window, { isForgotten: false }));
  await page.mouse.move(300, 300);
  await expect.poll(asked).toBe(2 * 61);
  await expect(page.getByRole("main").getByText("Priya Nair")).toBeVisible();
});

test("a page in the background asks nothing, and is up to date at once when it is shown again", async ({ page }) => {
  let asked = 0;
  page.on("request", (request) => request.url().endsWith("/api/alive") && asked++);
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await page.clock.runFor(60_000);
  await page.waitForTimeout(200);
  expect(asked).toBe(0);
  await setHidden(false);
  await expect.poll(() => asked, { timeout: 1_000 }).toBe(1);
});

test("when the session has ended, an open page closes without a click", async ({ context, page }) => {
  await context.clearCookies();
  await page.clock.runFor(10_000);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Arjun Menon")).toBeHidden();
});

test("on a small phone, neither the notice about the connection nor the navigation covers a message", async ({ context, page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(groupPath("demo-airport-second-night"));
  const [heading, button] = [page.getByRole("heading", { level: 1 }), page.getByRole("button", { name: "Join this ride" })];
  await expect(button).toBeEnabled();
  const [notice, message] = [page.getByText("You’re offline."), page.getByText(noConnection)];
  /** From where to where something is on the screen. */
  const place = async (part: Locator) => {
    const { y, height } = (await part.boundingBox())!;
    return { top: y, bottom: y + height };
  };
  const navigation = page.getByRole("navigation");
  const { top, bottom } = await place(navigation);
  // Now the button just fits on the screen, and the message, which is longer, does not.
  await page.setViewportSize({ width: 360, height: Math.ceil((await place(button)).bottom + bottom - top) });

  await context.setOffline(true);
  await expect(notice).toBeVisible();
  expect((await place(notice)).bottom).toBeLessThanOrEqual((await place(heading)).top);

  await button.click();
  await expect(message).toBeVisible();
  await expect.poll(async () => (await place(message)).bottom).toBeLessThanOrEqual((await place(navigation)).top);
  expect((await place(notice)).bottom).toBeLessThanOrEqual((await place(message)).top);
  await expect(notice).toBeInViewport({ ratio: 1 });
});

test("when the site has a problem, pressing Join says so, and the page stays", async ({ page }) => {
  await page.goto(groupPath("demo-airport-second-night"));
  const button = page.getByRole("button", { name: "Join this ride" });
  await expect(button).toBeEnabled();
  await db.execute(sql`alter table sessions rename to hidden_sessions`);
  try {
    await button.click();
    await expect(page.getByText("Something went wrong on our side. Please try again in a minute.")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ride to Kempegowda International Airport");
  } finally {
    await db.execute(sql`alter table hidden_sessions rename to sessions`);
  }
});

test("pressing Join without a connection says so, and the page stays", async ({ context, page }) => {
  await page.goto(groupPath("demo-airport-second-night"));
  const button = page.getByRole("button", { name: "Join this ride" });
  await expect(button).toBeEnabled();
  await context.setOffline(true);
  await button.click();
  await expect(page.getByText(noConnection)).toBeVisible();
  // The button does not wait for the connection. It can be pressed again.
  await expect(button).toBeEnabled();
  await context.setOffline(false);
  await button.click();
  await expect(page.getByRole("heading", { name: "You’re in!" })).toBeVisible();
});
