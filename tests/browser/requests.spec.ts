import { expect, type Page, type Route } from "@playwright/test";
import { and, asc, eq } from "drizzle-orm";
import { inShort, noConnection, noSeatForNow } from "@/messages";
import { findCommonPlaces } from "@/rules/common-places";
import { groupPath, NEW_GROUP_PATH, NOTIFICATIONS_PATH, TRIPS_PATH } from "@/rules/paths";
import { day, formatMoment, fromIndianTime, minute } from "@/rules/time";
import { withTrip } from "@/rules/trip-address";
import { db } from "@/server/db";
import { groups, memberships, notifications, requests, users } from "@/server/db/schema";
import { askToJoin, createGroup, joinGroup } from "@/server/groups";
import { leaveGroup } from "@/server/leaving";
import { approveRequest, rejectRequest, withdrawRequest } from "@/server/requests";
import { settings } from "@/settings";
import { test } from "../steps/devices";
import { ask, dateIn, memberOf, openGroup, openResults, resetGroups, tripAt, tripTomorrow } from "../steps/groups";
import { bell } from "../steps/notifications";
import { person } from "../steps/people";
import { nextUpdate } from "../steps/updates";

/*
 * Groups in which the organiser decides who joins (REQ-7), and notifications (REQ-17). The demo starts
 * with three such cabs to the station on the evening after next, organised by Karthik, Divya, and Farhan.
 */

test.beforeEach(resetGroups);

const main = (page: Page) => page.getByRole("main");
const shortNoConnection = inShort[noConnection]!;
const toStation = { place: findCommonPlaces("ksr")[0]!, departure: { date: dateIn(2), time: "18:00" } };
const [early, middle, late] = ["demo-station-early", "demo-majestic", "demo-station-late"].map(groupPath) as [string, string, string];

test("TEST-29: a student asks to join, the organiser sees who it is and accepts, and both are told", async ({ as }) => {
  const [rohan, karthik] = [await as("Rohan"), await as("Karthik")];
  await openResults(rohan, toStation);
  await expect(rohan.getByRole("listitem")).toHaveCount(3);
  await expect(rohan.getByRole("listitem").filter({ hasText: "Request to join" })).toHaveCount(3);
  // Nobody has to ask in an open group.
  await openResults(rohan);
  await expect(rohan.getByRole("heading", { name: "3 rides going your way" })).toBeVisible();
  await expect(rohan.getByText("Request to join")).toHaveCount(0);
  await openResults(rohan, toStation);
  await openGroup(rohan, "5:45 pm");
  const rules = /^Karthik Reddy will see your name and email, and can accept or decline\. If there’s no reply by .+, 4:45\spm, your request expires\./;
  await expect(rohan.getByText(rules)).toContainText(`by ${formatMoment(fromIndianTime(dateIn(2), "16:45"), new Date())}, your`);
  await rohan.getByRole("button", { name: "Request to join" }).click();
  await expect(rohan.getByRole("heading", { name: "Request sent" })).toBeVisible();
  await expect(rohan.getByText(/^You’ll see Karthik Reddy’s reply here and in your notifications\./)).toBeVisible();
  // Until then, Rohan does not have a seat, and learns nothing about the others.
  await expect(rohan.getByRole("img", { name: "1 of 4 seats taken" })).toBeVisible();
  await expect(main(rohan).getByText("Arjun")).toHaveCount(0);

  await karthik.goto(NOTIFICATIONS_PATH);
  await expect(karthik.getByRole("listitem").first()).toContainText("Rohan Mehta asked to join your ride");
  await karthik.getByRole("listitem").first().getByRole("link").click();
  const request = karthik.getByRole("listitem").filter({ hasText: "Rohan Mehta" });
  await expect(request).toContainText(person("Rohan").email);
  await rohan.clock.install();
  await rohan.reload();
  // Nobody reads who has asked in less than half a second, so the buttons do not react before.
  await karthik.waitForTimeout(500);
  await request.getByRole("button", { name: "Accept Rohan Mehta" }).click();
  await expect(karthik.getByRole("img", { name: "2 of 4 seats taken" })).toBeVisible();
  // It is his own group, so nobody has to tell him that he is in.
  await expect(karthik.getByRole("heading", { name: "Others can join your ride" })).toBeVisible();

  // Rohan’s open page changes by itself, and so does the bell.
  await rohan.clock.runFor(10_000);
  await expect(rohan.getByRole("heading", { name: "You’re in!" })).toBeVisible();
  await expect(bell(rohan)).toHaveAccessibleName("Notifications, 1 new");
  await bell(rohan).click();
  await expect(rohan.getByRole("listitem").first()).toContainText("Karthik Reddy accepted your request. You’re in!");
  await expect(bell(rohan)).toHaveAccessibleName("Notifications");
});

test("TEST-41: whoever is accepted in one of three groups stops waiting for the others, and nobody vanishes without a word", async ({ as }) => {
  const [rohan, karthik, divya] = [await as("Rohan"), await as("Karthik"), await as("Divya")];
  for (const address of [early, middle, late]) await ask(rohan, address);
  await rohan.goto(TRIPS_PATH);
  const waiting = rohan.getByRole("listitem").filter({ hasText: "Waiting for a reply until" });
  await expect(waiting).toHaveCount(3);
  // Soonest first, and each with its own deadline. Nobody has to be told to ask again.
  const deadlines = ["16:45", "17:00", "17:30"].map((time) => formatMoment(fromIndianTime(dateIn(2), time), new Date()));
  for (const [index, deadline] of deadlines.entries()) await expect(waiting.nth(index)).toContainText(deadline);
  await expect(rohan.getByText("Request to join")).toHaveCount(0);

  await divya.goto(middle);
  await expect(divya.getByRole("button", { name: /^Accept/ })).toHaveCount(1);
  await karthik.goto(early);
  await karthik.getByRole("button", { name: "Accept Rohan Mehta" }).click();
  await expect(karthik.getByRole("img", { name: "2 of 4 seats taken" })).toBeVisible();

  // Divya’s page is still open, and she is a moment too late.
  await divya.getByRole("button", { name: "Accept Rohan Mehta" }).click();
  await expect(divya.getByRole("listitem").filter({ hasText: "Rohan Mehta" })).toContainText("Cancelled");
  await expect(divya.getByRole("button", { name: /^(Accept|Decline)/ })).toHaveCount(0);

  await rohan.reload();
  await expect(rohan.getByRole("listitem").filter({ hasText: "Waiting for a reply until" })).toHaveCount(0);
  await bell(rohan).click();
  await expect(rohan.getByRole("listitem").first()).toContainText("You have a seat now, so your requests to Divya Shetty and Farhan Ali were cancelled.");
});

test("a screen reader also says when a ride fills up while someone waits, and when a seat opens up again", async ({ as }) => {
  const trip = tripAt(41 * day);
  const id = await createGroup(person("Meera").id, { ...trip, joining: "approval", seats: 2 });
  await askToJoin(person("Rohan").id, id);
  const rohan = await as("Rohan");
  await rohan.clock.install();
  await rohan.goto(groupPath(id));
  await expect(rohan.getByRole("heading", { name: "Request sent" })).toBeVisible();
  const announcement = rohan.getByRole("main").getByRole("status").first();
  await expect(announcement).toHaveText("");
  await memberOf(id, "Priya", trip);
  await nextUpdate(rohan, groupPath(id));
  await expect(announcement).toHaveText("Request sent. This ride is full right now. If a seat opens up, Meera Iyer can still accept you.");
  await leaveGroup(person("Priya").id, id);
  await nextUpdate(rohan, groupPath(id));
  await expect(announcement).toHaveText("Request sent. You’ll see Meera Iyer’s reply here and in your notifications.");
  await rohan.getByRole("button", { name: "Cancel request" }).click();
  await expect(announcement).toHaveText(
    "Request cancelled. 1 seat left. This is the last seat, so the others will see your name and phone number as soon as you’re accepted.",
  );
});

test("when the last seat is given away, others still wait, and can be accepted if a seat opens up", async ({ as }) => {
  const [rohan, priya, meera] = [await as("Rohan"), await as("Priya"), await as("Meera")];
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 2, fare: 1_000 });
  await rohan.goto(groupPath(id));
  // If Meera says yes, the cab is full, so nobody should read that their number stays private for now.
  await expect(rohan.getByText(/This is the last seat, so the others will see your name and phone number as soon as you’re accepted\.$/)).toBeVisible();
  for (const page of [rohan, priya]) await ask(page, groupPath(id));

  await meera.goto(groupPath(id));
  await meera.getByRole("button", { name: "Accept Rohan Mehta" }).click();
  await expect(meera.getByRole("heading", { name: "Your ride is full" })).toBeVisible();
  await expect(meera.getByText("Book a cab or an auto in any app, and update the booking status below.", { exact: true })).toBeVisible();
  await expect(meera.getByText(noSeatForNow)).toBeVisible();
  await expect(meera.getByRole("button", { name: "Accept Priya Nair" })).toBeDisabled();
  await expect(meera.getByRole("button", { name: "Decline Priya Nair" })).toBeEnabled();

  await priya.reload();
  await expect(priya.getByText(/^This ride is full right now\. If a seat opens up, Meera Iyer can still accept you\./)).toBeVisible();
  await expect(priya.getByRole("button", { name: "Cancel request" })).toBeVisible();
  // Rohan sees who else is in, but not who else has asked.
  await rohan.reload();
  await expect(rohan.getByRole("heading", { name: "Who’s in" })).toBeVisible();
  await expect(rohan.getByText(/Requests to join|Priya/)).toHaveCount(0);

  // The fare is not split between more people than the cab has seats, neither on the page nor in My trips.
  await expect(priya.getByText("About ₹500 each")).toBeVisible();
  await priya.goto(TRIPS_PATH);
  await expect(priya.getByRole("listitem").first()).toContainText("About ₹500 each");
  await priya.goto(groupPath(id));
  await priya.getByRole("button", { name: "Cancel request" }).click();
  await expect(priya.getByRole("heading", { name: "This ride is full" })).toBeVisible();
  // Now there is nobody left to say yes to.
  await meera.reload();
  await expect(meera.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(meera.getByText(noSeatForNow)).toHaveCount(0);
});

/** Answers a request that waits in a group, as if the organiser did it on another device. */
async function answer(how: typeof approveRequest, organiser: string, groupId: string, name = "Rohan") {
  const isWaiting = and(eq(requests.groupId, groupId), eq(requests.userId, person(name).id), eq(requests.status, "waiting"));
  const [request] = await db.select().from(requests).where(isWaiting);
  await how(person(organiser).id, String(request!.id));
}

test("pressing Accept or Decline twice answers one person, and nothing moves under the finger", async ({ as }) => {
  const meera = await as("Meera");
  for (const { button, says, status, days, size } of [
    { button: "Decline", says: "Declined", status: "rejected", days: 40, size: { width: 360, height: 740 } },
    { button: "Accept", says: "Accepted", status: "approved", days: 42, size: { width: 1280, height: 720 } },
  ]) {
    const id = await createGroup(person("Meera").id, { ...tripAt(days * day), joining: "approval", seats: 4 });
    for (const name of ["Rohan", "Priya", "Ananya"]) await askToJoin(person(name).id, id);
    await meera.setViewportSize(size);
    await meera.goto(groupPath(id));
    const [first, second] = ["Rohan Mehta", "Priya Nair"].map((name) => meera.getByRole("button", { name: `${button} ${name}` }));
    await expect(first!).toBeEnabled();
    await first!.scrollIntoViewIfNeeded();
    const [{ x, y, width, height }, before] = [(await first!.boundingBox())!, await second!.boundingBox()];
    for (let press = 0; press < 3; press++) {
      await meera.mouse.click(x + width / 2, y + height / 2);
      await meera.waitForTimeout(300);
    }
    await expect(meera.getByText(says)).toHaveCount(1);
    expect(await second!.boundingBox()).toEqual(before);
    const all = await db.select().from(requests).where(eq(requests.groupId, id)).orderBy(asc(requests.id));
    expect(all.map((request) => request.status)).toEqual([status, "waiting", "waiting"]);
  }
});

/** Where the buttons for the requests are on the screen, by their names. */
function placesOfButtons(page: Page) {
  return page.getByRole("button", { name: /^(Accept|Decline) / }).evaluateAll((buttons) =>
    Object.fromEntries(
      buttons.map((button) => {
        const { x, y } = button.getBoundingClientRect();
        return [button.textContent!, { x: Math.round(x), y: Math.round(y) }];
      }),
    ),
  );
}

for (const [index, width] of [320, 360, 390, 412, 600, 768, 820, 1024, 1280].entries()) {
  test(`at ${width} pixels, no button for a request moves under the finger, whatever happens`, async ({ as }) => {
    const rohan = person("Rohan");
    // An ordinary long name, and an address that is longer than any phone is wide.
    const longName = "Venkatasubramanian Krishnamurthy";
    const longEmail = `${"venkatasubramanian.krishnamurthy".repeat(2)}@campusride.example`;
    await db.update(users).set({ name: longName, email: longEmail }).where(eq(users.id, rohan.id));
    try {
      const trip = { ...tripAt((40 + index) * day), fare: settings.group.maxFareRupees };
      const id = await createGroup(person("Meera").id, { ...trip, joining: "approval", seats: 6 });
      const everyone = ["Rohan", "Priya", "Ananya", "Divya", "Karthik", "Farhan", "Arjun"];
      for (const name of everyone) await askToJoin(person(name).id, id);
      const meera = await as("Meera");
      await meera.clock.install();
      await meera.setViewportSize({ width, height: 1_400 });
      await meera.goto(groupPath(id));
      await expect(meera.getByRole("button", { name: "Decline Arjun Menon" })).toBeEnabled();
      // Some browsers scroll along when something above grows or shrinks, but not all of them.
      await meera.addStyleTag({ content: "body { overflow-anchor: none }" });
      await meera.getByRole("heading", { name: "Requests to join" }).evaluate((heading) => heading.scrollIntoView());

      const start = await placesOfButtons(meera);
      /** Presses where the button was at the start, like someone who goes through the list quickly. */
      const press = (name: string) => meera.mouse.click(start[name]!.x + 30, start[name]!.y + 22);
      async function expectNothingMoved(when: string) {
        const now = Object.entries(await placesOfButtons(meera)).filter(([name]) => start[name]);
        expect(now.length, when).toBeGreaterThan(0);
        expect(Object.fromEntries(now), when).toEqual(Object.fromEntries(now.map(([name]) => [name, start[name]])));
        const page = await meera.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
        expect(page[0], `${when}, the page fits on the screen`).toBeLessThanOrEqual(page[1]!);
      }

      let letGo = () => {};
      const isTime = new Promise<void>((resolve) => (letGo = resolve));
      await meera.route("**/approve", (route) => isTime.then(() => route.continue()), { times: 1 });
      await press(`Accept ${longName}`);
      await expect(meera.getByRole("button", { name: /^Accepting…/ })).toBeVisible();
      await expectNothingMoved("while the first yes is on its way");
      letGo();
      await expect(meera.getByText("Accepted")).toHaveCount(1);
      await expectNothingMoved("after the first yes");

      await meera.route("**/approve", (route) => route.abort(), { times: 1 });
      await press("Accept Priya Nair");
      await expect(meera.getByText(shortNoConnection)).toBeVisible();
      await expectNothingMoved("with a message");

      await askToJoin(person("Vikram").id, id);
      await meera.clock.runFor(10_000);
      await expect(meera.getByRole("button", { name: "Accept Vikram Singh" })).toBeVisible();
      await expectNothingMoved("after an update");

      await press("Accept Priya Nair");
      await expect(meera.getByText("Accepted")).toHaveCount(2);
      await expect(meera.getByText(shortNoConnection)).toHaveCount(0);
      // Three more, on another device.
      for (const name of ["Ananya", "Divya", "Karthik"]) await answer(approveRequest, "Meera", id, name);
      await meera.clock.runFor(10_000);
      await expect(meera.getByRole("heading", { name: "Your ride is full" })).toBeVisible();
      await expectNothingMoved("when the cab is full");
      // This one cannot be pressed any more, but it still keeps its place.
      await press("Accept Farhan Ali");
      await press("Decline Arjun Menon");
      await expect(meera.getByText("Declined")).toHaveCount(1);
      await expectNothingMoved("after a no");

      const all = await db.select().from(requests).where(eq(requests.groupId, id)).orderBy(asc(requests.id));
      const [yes, no, open] = ["approved", "rejected", "waiting"];
      expect(all.map(({ status }) => status)).toEqual([yes, yes, yes, yes, yes, open, no, open]);
    } finally {
      await db.update(users).set({ name: rohan.name, email: rohan.email }).where(eq(users.id, rohan.id));
    }
  });
}

test("in a cab for two, nothing moves either when the first yes fills it", async ({ as }) => {
  const meera = await as("Meera");
  for (const [index, width] of [360, 640, 1280].entries()) {
    const id = await createGroup(person("Meera").id, { ...tripAt((40 + index) * day), joining: "approval", seats: 2, fare: 1_200 });
    for (const name of ["Rohan", "Priya", "Ananya"]) await askToJoin(person(name).id, id);
    await meera.setViewportSize({ width, height: 1_400 });
    await meera.goto(groupPath(id));
    await meera.addStyleTag({ content: "body { overflow-anchor: none }" });
    await expect(meera.getByRole("button", { name: "Decline Ananya Rao" })).toBeEnabled();
    const start = await placesOfButtons(meera);
    await meera.getByRole("button", { name: "Accept Rohan Mehta" }).click();
    await expect(meera.getByRole("heading", { name: "Your ride is full" })).toBeVisible();
    const others = Object.entries(start).filter(([name]) => !name.endsWith("Rohan Mehta"));
    expect(await placesOfButtons(meera), `at ${width} pixels`).toEqual(Object.fromEntries(others));
  }
});

test("a request that appears where someone is about to press something else is not answered by that", async ({ as }) => {
  const meera = await as("Meera");
  await meera.clock.install();
  await meera.setViewportSize({ width: 360, height: 740 });
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  await meera.goto(groupPath(id));
  const share = meera.getByRole("link", { name: "Share on WhatsApp" });
  await expect(meera.getByText("No requests yet. You’ll see new ones here and in your notifications.")).toBeVisible();
  await share.scrollIntoViewIfNeeded();
  // Meera wants to share the link. In that moment, two requests push the button down, and take its place.
  await share.evaluate((link) => {
    const { left, top, right, bottom } = link.getBoundingClientRect();
    const seen = Object.assign(window, { pressed: [] as string[] });
    new MutationObserver((_, observer) => {
      for (let y = top + 2; y < bottom; y += 4) {
        for (let x = left + 2; x < right; x += 10) {
          const button = document.elementFromPoint(x, y)?.closest("button");
          if (!button || seen.pressed.includes(button.textContent!)) continue;
          observer.disconnect();
          seen.pressed.push(button.textContent!);
          button.click();
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  for (const name of ["Rohan", "Priya"]) await askToJoin(person(name).id, id);
  await meera.clock.runFor(10_000);
  await expect(meera.getByRole("button", { name: "Accept Priya Nair" })).toBeVisible();
  // Without buttons in that place, this test would not test anything.
  await expect.poll(() => meera.evaluate(() => (window as unknown as { pressed: string[] }).pressed.length)).toBeGreaterThan(0);
  await meera.waitForTimeout(700);
  const waiting = and(eq(requests.groupId, id), eq(requests.status, "waiting"));
  expect(await db.$count(requests, waiting)).toBe(2);
  // A moment later, they work.
  await meera.clock.runFor(500);
  await meera.getByRole("button", { name: "Accept Priya Nair" }).click();
  await expect(meera.getByText("Accepted")).toBeVisible();
});

test("someone who cancels a moment too late reads why, and that they are in", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  await ask(rohan, groupPath(id));
  await answer(approveRequest, "Meera", id);
  await rohan.getByRole("button", { name: "Cancel request" }).click();
  for (const update of ["the first", "a later one"]) {
    await expect(rohan.getByRole("heading", { name: "You’re in!" }), update).toBeVisible();
    await expect(rohan.getByText("Too late to cancel. Your request has already been accepted."), update).toBeVisible();
    await rohan.clock.runFor(10_000);
  }
});

test("an organiser whose answer got lost reads that next to the name, and can press again", async ({ as }) => {
  const meera = await as("Meera");
  await meera.clock.install();
  await meera.setViewportSize({ width: 360, height: 640 });
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  for (const name of ["Rohan", "Priya", "Ananya"]) await askToJoin(person(name).id, id);
  await meera.goto(groupPath(id));
  const list = meera.locator("section").filter({ has: meera.getByRole("heading", { name: "Requests to join" }) });
  const row = (name: string) => list.getByRole("listitem").filter({ hasText: name });
  const button = (name: string) => meera.getByRole("button", { name });
  await expect(button("Accept Rohan Mehta")).toBeEnabled();
  await meera.route("**/approve", (route) => route.abort(), { times: 1 });
  await meera.route("**/reject", (route) => route.fulfill({ status: 500, body: "" }), { times: 1 });
  await button("Accept Rohan Mehta").click();
  await button("Decline Priya Nair").click();
  const both = async (update: string) => {
    await expect(row("Rohan Mehta").getByRole("alert"), update).toHaveText(shortNoConnection);
    await expect(row("Priya Nair").getByRole("alert"), update).toHaveText("Didn’t work. Try again.");
    await expect(row("Ananya Rao").getByRole("alert"), update).toHaveCount(0);
  };
  await both("at once");

  // The messages do not go away while nobody has done anything, although the page has updated itself.
  await askToJoin(person("Farhan").id, id);
  await meera.clock.runFor(30_000);
  await expect(button("Accept Farhan Ali")).toBeAttached();
  await both("three updates later");

  let letGo = () => {};
  const isTime = new Promise<void>((resolve) => (letGo = resolve));
  await meera.route("**/approve", (route) => isTime.then(() => route.continue()), { times: 1 });
  await button("Accept Rohan Mehta").click();
  await expect(row("Rohan Mehta").getByRole("button", { name: /^Accepting…/ })).toBeVisible();
  await expect(row("Rohan Mehta").getByRole("alert")).toHaveCount(0);
  letGo();
  await expect(row("Rohan Mehta")).toContainText("Accepted");
  await button("Decline Priya Nair").click();
  await expect(row("Priya Nair")).toContainText("Declined");
  await expect(main(meera).getByRole("alert")).toHaveCount(0);
});

test("a yes on a page that is a moment behind counts for someone who took their request back and asked again", async ({ as }) => {
  const meera = await as("Meera");
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  await askToJoin(person("Rohan").id, id);
  await meera.goto(groupPath(id));
  const accept = meera.getByRole("button", { name: "Accept Rohan Mehta" });
  await expect(accept).toBeEnabled();
  await withdrawRequest(person("Rohan").id, id);
  await askToJoin(person("Rohan").id, id);
  await accept.click();
  await expect(meera.getByText("Accepted")).toBeVisible();
  await expect(meera.getByRole("button", { name: /^(Accept|Decline)/ })).toHaveCount(0);
});

for (const { what, fail } of [
  { what: "the connection breaks", fail: (route: Route) => route.abort() },
  { what: "the site has a problem", fail: (route: Route) => route.fulfill({ status: 500, body: "" }) },
]) {
  test(`when ${what} while the page updates itself, the student still reads that joining did not work`, async ({ as }) => {
    const rohan = await as("Rohan");
    await rohan.clock.install();
    await rohan.goto(groupPath("demo-airport-evening"));
    let answer = () => {};
    const isTime = new Promise<void>((resolve) => (answer = resolve));
    await rohan.route("**/join", (route) => isTime.then(() => fail(route)), { times: 1 });
    await rohan.getByRole("button", { name: "Join this ride" }).click();
    await expect(rohan.getByRole("button", { name: "Joining…" })).toBeVisible();

    await joinGroup(person("Priya").id, "demo-airport-evening");
    await rohan.clock.runFor(10_000);
    await expect(rohan.getByRole("img", { name: "2 of 3 seats taken" })).toBeVisible();
    answer();
    const message = rohan.getByRole("alert").filter({ hasText: /again/ });
    for (const update of ["at once", "after some more updates"]) {
      await expect(message, update).toBeVisible();
      await rohan.clock.runFor(30_000);
      await rohan.waitForTimeout(300);
    }
    await rohan.getByRole("button", { name: "Join this ride" }).click();
    await expect(rohan.getByRole("heading", { name: "Your ride is full" })).toBeVisible();
    await expect(message).toHaveCount(0);
  });
}

test("nobody reads that something went wrong when only the answer got lost, and the page shows that it worked", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  await rohan.goto(groupPath("demo-airport-evening"));
  let lose = () => {};
  const isTime = new Promise<void>((resolve) => (lose = resolve));
  await rohan.route("**/join", (route) => route.fetch().then(() => isTime).then(() => route.abort()));
  await rohan.getByRole("button", { name: "Join this ride" }).click();
  await expect.poll(() => db.$count(memberships, eq(memberships.userId, person("Rohan").id))).toBe(1);
  await rohan.clock.runFor(10_000);
  await expect(rohan.getByRole("heading", { name: "You’re in!" })).toBeVisible();
  const lost = rohan.waitForEvent("requestfailed");
  lose();
  await lost;
  await rohan.waitForTimeout(500);
  await expect(main(rohan).getByRole("alert")).toHaveCount(0);
});

test("a message about the connection is gone once the page is up to date again", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  await ask(rohan, groupPath(id));
  await rohan.context().setOffline(true);
  await rohan.getByRole("button", { name: "Cancel request" }).click();
  await expect(rohan.getByText(noConnection)).toBeVisible();
  await answer(rejectRequest, "Meera", id);
  await rohan.context().setOffline(false);
  await expect(async () => {
    await rohan.clock.runFor(10_000);
    await expect(rohan.getByRole("heading", { name: "Your request was declined" })).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(rohan.getByText(noConnection)).toHaveCount(0);
});

test("with the keyboard, the next step is one Tab away", async ({ as }) => {
  const [rohan, meera] = [await as("Rohan"), await as("Meera")];
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  await askToJoin(person("Ananya").id, id);
  await rohan.goto(groupPath(id));
  // Unlike a click, a key does not wait until the page has finished loading.
  await expect(rohan.getByRole("button", { name: "Request to join" })).toBeEnabled();
  await rohan.getByRole("button", { name: "Request to join" }).press("Enter");
  await expect(rohan.getByRole("button", { name: "Cancel request" })).toBeVisible();
  await rohan.keyboard.press("Tab");
  await expect(rohan.getByRole("button", { name: "Cancel request" })).toBeFocused();

  await meera.goto(groupPath(id));
  await meera.route("**/approve", (route) => route.abort(), { times: 1 });
  await expect(meera.getByRole("button", { name: "Accept Ananya Rao" })).toBeEnabled();
  await meera.getByRole("button", { name: "Accept Ananya Rao" }).press("Enter");
  await expect(meera.getByText(shortNoConnection)).toBeVisible();
  // To try again, it only takes another Enter.
  await expect(meera.getByRole("button", { name: "Accept Ananya Rao" })).toBeFocused();
  await meera.keyboard.press("Enter");
  await expect(meera.getByText("Accepted")).toBeVisible();
  await meera.keyboard.press("Tab");
  await expect(meera.getByRole("button", { name: "Accept Rohan Mehta" })).toBeFocused();
});

test("a request that nobody answered in time says so on both sides, and leads to other groups", async ({ as }) => {
  const [rohan, meera] = [await as("Rohan"), await as("Meera")];
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats: 4 });
  await ask(rohan, groupPath(id));
  await db.update(groups).set({ departsAt: new Date(Date.now() + 50 * minute) }).where(eq(groups.id, id));

  await rohan.reload();
  await expect(rohan.getByRole("heading", { name: "Your request expired" })).toBeVisible();
  await expect(rohan.getByRole("button", { name: /Request to join|Cancel request/ })).toHaveCount(0);
  await expect(rohan.getByRole("link", { name: "Search for this trip" })).toBeVisible();
  await rohan.goto(TRIPS_PATH);
  await expect(rohan.getByRole("listitem").first()).toContainText("Request expired");
  await expect(rohan.getByRole("listitem").first()).not.toContainText(/Request (sent|to join)/);
  await expect(rohan.getByText(/While you wait|Leaving soon/)).toHaveCount(0);

  await meera.goto(groupPath(id));
  await expect(meera.getByText("Expired", { exact: true })).toBeVisible();
  await expect(meera.getByText(person("Rohan").email)).toHaveCount(0);
  await expect(meera.getByRole("button", { name: /^(Accept|Decline)/ })).toHaveCount(0);
});

test("with more than nine new notifications, the bell stops counting", async ({ as }) => {
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), seats: 4 });
  const news = { userId: person("Ananya").id, groupId: id, kind: "new_member", personId: person("Rohan").id } as const;
  await db.insert(notifications).values(Array(10).fill(news));
  const ananya = await as("Ananya");
  await ananya.goto("/profile");
  await expect(bell(ananya)).toHaveAccessibleName("Notifications, 10 new");
  await expect(bell(ananya)).toHaveText(/9\+$/);
});

test("someone who takes back a request can ask again, and someone who was declined sees other groups instead", async ({ as }) => {
  const [rohan, karthik] = [await as("Rohan"), await as("Karthik")];
  await ask(rohan, early);
  await rohan.getByRole("button", { name: "Cancel request" }).click();
  await expect(rohan.getByRole("button", { name: "Request to join" })).toBeVisible();
  for (const address of [early, middle]) await ask(rohan, address);
  // The results tell apart who has been asked already.
  await openResults(rohan, toStation);
  const asked = rohan.getByRole("listitem").filter({ hasText: "Request sent" });
  await expect(asked).toHaveCount(2);
  await expect(rohan.getByRole("listitem").filter({ hasText: "Request to join" })).toContainText("Farhan Ali");

  await karthik.goto(early);
  await karthik.getByRole("button", { name: "Decline Rohan Mehta" }).click();
  await expect(karthik.getByRole("listitem").filter({ hasText: "Rohan Mehta" })).toHaveText(/Declined/);
  await expect(karthik.getByText(person("Rohan").email)).toHaveCount(0);

  await rohan.goto(early);
  await expect(rohan.getByRole("heading", { name: "Your request was declined" })).toBeVisible();
  // Nothing sounds as if he could still get in.
  await expect(rohan.getByText("About ₹700", { exact: true })).toBeVisible();
  await expect(rohan.getByText(/including you|see everyone’s name/)).toHaveCount(0);
  await expect(rohan.getByRole("button", { name: "Request to join" })).toHaveCount(0);
  await expect(rohan.getByRole("heading", { name: "Other rides for this trip" })).toBeInViewport();
  await expect(asked).toContainText("Divya Shetty");
  // The search does not offer that group any more either.
  await openResults(rohan, toStation);
  await expect(rohan.getByRole("listitem")).toHaveCount(2);
});

test("TEST-46: starting a group while requests wait asks first, and then ends them", async ({ as }) => {
  const rohan = await as("Rohan");
  for (const address of [early, middle]) await ask(rohan, address);
  await rohan.goto(withTrip(NEW_GROUP_PATH, tripTomorrow(toStation)));
  await rohan.getByText("People I accept").click();
  // Pressing Enter twice does not agree to something that nobody could read yet.
  await rohan.getByLabel(/^Total fare/).focus();
  for (let press = 0; press < 2; press++) {
    await rohan.keyboard.press("Enter");
    await rohan.waitForTimeout(300);
  }
  const question = rohan.getByText("If you create your own ride, your 2 waiting requests for this trip will be cancelled.");
  await expect(question).toBeVisible();
  expect(await db.$count(requests, and(eq(requests.userId, person("Rohan").id), eq(requests.status, "waiting")))).toBe(2);
  await rohan.waitForTimeout(500);
  await rohan.getByRole("button", { name: "Create my ride anyway" }).click();
  await expect(rohan.getByRole("heading", { name: "Others can join your ride" })).toBeVisible();
  // The organiser sees how others get in, before the first one asks.
  await expect(rohan.getByText("Share it with people going the same way.")).toBeVisible();
  await expect(rohan.getByText("No requests yet. You’ll see new ones here and in your notifications.")).toBeVisible();

  await rohan.goto(TRIPS_PATH);
  await expect(rohan.getByRole("listitem")).toHaveCount(2);
  await expect(rohan.getByText("Waiting for a reply until")).toHaveCount(0);
});

test("TEST-77: what is new is still new after signing in on another device, until someone has seen it", async ({ as }) => {
  const meera = await as("Meera");
  await meera.goto("/search");
  await expect(bell(meera)).toHaveAccessibleName(/^Notifications, \d+ new$/);
  await bell(meera).click();
  // The number goes away, and the marks stay until she leaves.
  await expect(bell(meera)).toHaveAccessibleName("Notifications");
  await expect(meera.getByText("New:").first()).toBeAttached();
  await meera.getByRole("link", { name: "My trips" }).click();
  await expect(meera.getByRole("heading", { name: "My trips" })).toBeVisible();
  await bell(meera).click();
  await expect(meera.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await expect(meera.getByText("New:")).toHaveCount(0);
});
