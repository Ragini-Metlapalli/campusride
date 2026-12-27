import { expect, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { noConnection } from "@/messages";
import { groupPath, leavePath, NOTIFICATIONS_PATH, TRIPS_PATH } from "@/rules/paths";
import { day, minute } from "@/rules/time";
import { db } from "@/server/db";
import { formerMembers, groups, requests, users } from "@/server/db/schema";
import { askToJoin, createGroup, joinGroup } from "@/server/groups";
import { leaveGroup } from "@/server/leaving";
import { setBooking } from "@/server/managing";
import { settings } from "@/settings";
import { test } from "../steps/devices";
import { expectToFit } from "../steps/fit";
import { ask, memberOf, openResults, resetGroups, tripAt } from "../steps/groups";
import { bell } from "../steps/notifications";
import { person } from "../steps/people";
import { pressAsSoonAs, tapImpatiently } from "../steps/taps";
import { nextUpdate } from "../steps/updates";

/* Leaving a group, and handing it over (REQ-10). */

test.beforeEach(resetGroups);

const main = (page: Page) => page.getByRole("main");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const lateCab = "demo-airport-after-midnight";

/** A group of Meera's with these members, in 40 days, so that it clashes with nothing. */
async function groupOf(others: string[], changes: Partial<Parameters<typeof createGroup>[1]> = {}) {
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), seats: 4, ...changes });
  for (const name of others) await memberOf(id, name, tripAt(40 * day));
  return id;
}

async function openQuestion(page: Page, id: string) {
  await page.goto(leavePath(id));
  // Nobody reads a question in less than half a second, so its button does not react before.
  await page.waitForTimeout(600);
}

/** Presses the middle of where something is on the screen, whatever is there by then. */
async function middleOf(part: Locator) {
  const { x, y, width, height } = (await part.boundingBox())!;
  return [x + width / 2, y + height / 2] as const;
}

test("TEST-54: a member finds the way out, leaves, and everyone sees it", async ({ as }) => {
  const [priya, meera] = [await as("Priya"), await as("Meera")];
  await joinGroup(person("Priya").id, lateCab);
  await meera.clock.install();
  await meera.goto(groupPath(lateCab));
  await expect(meera.getByRole("img", { name: "3 of 4 seats taken" })).toBeVisible();

  await priya.goto(groupPath(lateCab));
  await priya.getByRole("link", { name: "Leave this ride" }).click();
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await expect(priya).toHaveTitle("Leave this ride? · CampusRide");
  await expect(main(priya)).toContainText("Ride to Kempegowda International Airport");
  await expect(priya.getByText("Everyone else in the ride will be notified.")).toBeVisible();
  // First she changes her mind.
  await priya.getByRole("link", { name: "Keep my seat" }).click();
  await expect(heading(priya, "You’re in!")).toBeVisible();

  await priya.getByRole("link", { name: "Leave this ride" }).click();
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await priya.waitForTimeout(600);
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();
  await expect(priya).toHaveURL(groupPath(lateCab));
  await expect(main(priya).getByText("Meera Iyer")).toHaveCount(0);
  await expect(heading(priya, "Other rides for this trip")).toBeVisible();
  // The ride itself is not one of the others.
  await expect(priya.getByRole("listitem").filter({ hasText: "12:30 am" })).toHaveCount(0);

  await meera.clock.runFor(10_000);
  await expect(meera.getByRole("img", { name: "2 of 4 seats taken" })).toBeVisible();
  await expect(main(meera).getByText("Priya Nair")).toHaveCount(0);
  await meera.goto(NOTIFICATIONS_PATH);
  await expect(meera.getByRole("listitem").first()).toContainText("Priya Nair is no longer in your ride");

  // Now another ride for that night is possible, and coming back as well.
  await openResults(priya);
  await expect(priya.getByText("You already have a ride for this trip.")).toHaveCount(0);
  await priya.goto(groupPath(lateCab));
  await button(priya, "Join again").click();
  await expect(heading(priya, "You’re in!")).toBeVisible();
});

test("TEST-12: Back does not bring back the names, and neither does waiting for the next update", async ({ as }) => {
  const priya = await as("Priya");
  await joinGroup(person("Priya").id, lateCab);
  await priya.clock.install();
  await priya.goto(TRIPS_PATH);
  await priya.getByRole("listitem").first().getByRole("link").click();
  await expect(main(priya).getByText("Meera Iyer")).toBeVisible();
  await priya.getByRole("link", { name: "Leave this ride" }).click();
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await priya.clock.runFor(600);
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();

  await priya.goBack();
  await expect(heading(priya, "You left this ride")).toBeVisible();
  await expect(main(priya).getByText("Meera Iyer")).toHaveCount(0);
  await nextUpdate(priya, groupPath(lateCab));
  await expect(heading(priya, "You left this ride")).toBeVisible();
  await expect(main(priya).getByText("Meera Iyer")).toHaveCount(0);
  await priya.goBack();
  await expect(heading(priya, "My trips")).toBeVisible();
  await expect(priya.getByText("12:30 am")).toHaveCount(0);
  // The question is over, whichever way someone gets to it.
  await priya.goto(leavePath(lateCab));
  await expect(priya).toHaveURL(groupPath(lateCab));
});

test("TEST-55: the organiser reads who takes over, and that member finds everything an organiser needs", async ({ as }) => {
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  const id = await groupOf(["Priya", "Rohan"], { joining: "approval" });
  await askToJoin(person("Ananya").id, id);
  await openQuestion(meera, id);
  await expect(meera.getByText("Priya Nair will take over. Everyone in the ride will be notified.")).toBeVisible();
  await button(meera, "Leave").click();
  await expect(heading(meera, "You left this ride")).toBeVisible();
  await expect(meera.getByText(/Requests to join|Ananya/)).toHaveCount(0);

  await priya.goto("/profile");
  await bell(priya).click();
  await expect(priya.getByRole("listitem").first()).toContainText("Meera Iyer left, and you manage this ride now");
  await priya.getByRole("listitem").first().getByRole("link").click();
  await expect(heading(priya, "You manage this ride now")).toBeVisible();
  await expect(heading(priya, "Manage your ride")).toBeVisible();
  await expect(button(priya, "Accept Ananya Rao")).toBeVisible();
  await expect(priya.getByRole("listitem").filter({ hasText: "Priya Nair" })).toContainText("Manages this ride");
});

test("an organiser who is alone reads that it cancels the ride, and whoever asked learns about it", async ({ as }) => {
  const [meera, rohan] = [await as("Meera"), await as("Rohan")];
  const id = await groupOf([], { joining: "approval", fare: 1_200 });
  await ask(rohan, groupPath(id));
  await meera.goto(groupPath(id));
  await meera.getByRole("link", { name: "Cancel this ride" }).click();
  await expect(heading(meera, "Cancel this ride?")).toBeVisible();
  await expect(meera.getByText("Rohan Mehta asked to join and will be notified.")).toBeVisible();
  await meera.waitForTimeout(600);
  await button(meera, "Cancel ride").click();
  await expect(heading(meera, "This ride was cancelled")).toBeVisible();

  await rohan.reload();
  await expect(heading(rohan, "This ride was cancelled")).toBeVisible();
  // A fare for nobody would be a strange number, and there is nothing to join, share, or count.
  await expect(main(rohan).getByText(/₹|∞|seats|Pickup point|Who’s in/)).toHaveCount(0);
  await expect(rohan.getByRole("button", { name: /join/i })).toHaveCount(0);
  await expect(rohan.getByRole("link", { name: "Search for this trip" })).toBeVisible();
  await rohan.goto(NOTIFICATIONS_PATH);
  await expect(rohan.getByRole("listitem").first()).toContainText("Meera Iyer cancelled this ride");
});

test("someone who joins while the organiser is about to cancel keeps the ride, and takes over", async ({ as }) => {
  const [meera, rohan] = [await as("Meera"), await as("Rohan")];
  const id = await groupOf([]);
  await openQuestion(meera, id);
  await expect(heading(meera, "Cancel this ride?")).toBeVisible();
  await joinGroup(person("Rohan").id, id);
  await button(meera, "Cancel ride").click();
  await expect(heading(meera, "You left this ride")).toBeVisible();
  await rohan.goto(groupPath(id));
  await expect(heading(rohan, "You manage this ride now")).toBeVisible();
});

test("someone who has another ride by now still reads that the ride was cancelled", async ({ as }) => {
  const rohan = await as("Rohan");
  const id = await groupOf([], { joining: "approval" });
  await askToJoin(person("Rohan").id, id);
  await leaveGroup(person("Meera").id, id);
  await joinGroup(person("Rohan").id, await createGroup(person("Divya").id, { ...tripAt(40 * day), seats: 4 }));
  await rohan.goto(groupPath(id));
  await expect(heading(rohan, "This ride was cancelled")).toBeVisible();
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
});

for (const [index, width] of [320, 360, 1280].entries()) {
  test(`at ${width} pixels, tapping the same spot again and again does nothing that nobody wanted`, async ({ as }) => {
    test.slow();
    const priya = await as("Priya");
    await priya.setViewportSize({ width, height: 740 });
    const id = await createGroup(person("Meera").id, { ...tripAt((40 + index) * day), seats: 4 });
    const seatsGivenUp = () => db.$count(formerMembers, eq(formerMembers.groupId, id));
    for (const pause of [150, 700, 1_300]) {
      await joinGroup(person("Priya").id, id);
      const before = await seatsGivenUp();
      await priya.goto(groupPath(id));
      const line = priya.getByRole("link", { name: "Leave this ride" });
      await line.scrollIntoViewIfNeeded();
      const spot = await middleOf(line);
      // Three taps on the line that only leads to the question.
      for (let tap = 0; tap < 3; tap++) {
        await priya.mouse.click(...spot);
        await priya.waitForTimeout(pause);
      }
      expect(await seatsGivenUp(), `after tapping the line every ${pause} ms`).toBe(before);

      await openQuestion(priya, id);
      const leave = await middleOf(button(priya, "Leave"));
      for (let tap = 0; tap < 3; tap++) {
        await priya.mouse.click(...leave);
        await priya.waitForTimeout(pause);
      }
      // Out, and not in again.
      await expect(heading(priya, "You left this ride")).toBeVisible();
      expect(await seatsGivenUp(), `after tapping Leave every ${pause} ms`).toBe(before + 1);
      await priya.goto(groupPath(id));
      await expect(heading(priya, "You left this ride")).toBeVisible();
    }
  });
}

test("at every width, the way back in is not where someone has just pressed Leave", async ({ as }) => {
  test.slow();
  const priya = await as("Priya");
  for (const [index, joining] of (["open", "approval"] as const).entries()) {
    const trip = tripAt((45 + index * 2) * day);
    const id = await createGroup(person("Meera").id, { ...trip, seats: 4, joining });
    await memberOf(id, "Priya", trip);
    const spots: { width: number; spot: readonly [number, number] }[] = [];
    await priya.goto(leavePath(id));
    for (const width of [320, 360, 390, 412, 600, 768, 820, 1024, 1280]) {
      await priya.setViewportSize({ width, height: 740 });
      spots.push({ width, spot: await middleOf(button(priya, "Leave")) });
    }
    await leaveGroup(person("Priya").id, id);
    await priya.goto(groupPath(id));
    const back = button(priya, joining === "open" ? "Join again" : "Request to join again");
    for (const { width, spot: [x, y] } of spots) {
      await priya.setViewportSize({ width, height: 740 });
      const { x: left, y: top, width: wide, height } = (await back.boundingBox())!;
      const isThere = x > left - 10 && x < left + wide + 10 && y > top - 10 && y < top + height + 10;
      expect(isThere, `${joining}, ${width} pixels wide`).toBe(false);
    }
  }
});

test("whoever has left and asks again does not take it back by one tap more, nor the other way round", async ({ as }) => {
  test.setTimeout(60_000);
  const priya = await as("Priya");
  for (const [index, width] of [320, 360, 390, 412, 768, 1280].entries()) {
    await priya.setViewportSize({ width, height: 740 });
    const trip = tripAt((50 + index * 2) * day);
    const id = await createGroup(person("Meera").id, { ...trip, seats: 4, joining: "approval" });
    await memberOf(id, "Priya", trip);
    await leaveGroup(person("Priya").id, id);
    const asked = async () => (await db.select().from(requests).where(eq(requests.groupId, id))).map(({ status }) => status);
    await priya.goto(groupPath(id));
    await tapImpatiently(priya, "Request to join again");
    await expect(heading(priya, "Request sent")).toBeVisible();
    await expect(priya.getByText(/Still need a ride|Other rides for this trip/)).toHaveCount(0);
    expect(await asked(), `asked, ${width} pixels wide`).toEqual(["waiting"]);
    await tapImpatiently(priya, "Cancel request");
    await expect(button(priya, "Request to join again")).toBeVisible();
    expect(await asked(), `taken back, ${width} pixels wide`).toEqual(["withdrawn"]);
  }
});

test("whoever comes back too late reads why, right where the button was, and it stays there", async ({ as }) => {
  const priya = await as("Priya");
  await priya.clock.install();
  for (const { index, seats, why, end } of [
    { index: 0, seats: 2, why: "All seats are taken now.", end: (id: string) => joinGroup(person("Rohan").id, id) },
    { index: 1, seats: 4, why: "Booking has started, so you can’t join again.", end: (id: string) => setBooking(person("Meera").id, id, "booking") },
  ]) {
    const trip = tripAt((45 + index * 2) * day);
    const id = await createGroup(person("Meera").id, { ...trip, seats });
    await memberOf(id, "Priya", trip);
    await leaveGroup(person("Priya").id, id);
    await priya.goto(groupPath(id));
    await expect(priya.getByText("You can join again if you change your mind.")).toBeVisible();
    await expect(button(priya, "Join again")).toBeEnabled();
    await priya.clock.runFor(600);
    // From the top of the page, because the page can scroll in between.
    const top = (part: Locator) => part.evaluate((each) => each.getBoundingClientRect().top + window.scrollY);
    const place = await top(button(priya, "Join again"));
    await end(id);
    await button(priya, "Join again").click();
    const message = priya.getByText(/^(This ride just filled up|Too late to join\. Booking has just started)\.$/);
    await expect(priya.getByText(why, { exact: true })).toBeVisible();
    await expect(message).toBeVisible();
    expect(Math.abs((await top(message)) - place)).toBeLessThan(60);
    await nextUpdate(priya, groupPath(id));
    await expect(message).toBeVisible();
    // After loading the page again, there is no empty box in its place.
    await priya.reload();
    await expect(priya.getByText(why, { exact: true })).toBeVisible();
    await expect(message).toHaveCount(0);
    expect(await main(priya).locator("section").evaluateAll((all) => all.filter((each) => each.clientHeight > 0 && !each.textContent?.trim()).length)).toBe(0);
  }
});

test("a tap that is on its way when the question appears does not answer it", async ({ as }) => {
  const priya = await as("Priya");
  const id = await groupOf(["Priya"]);
  await priya.goto(groupPath(id));
  await pressAsSoonAs(priya, "Leave");
  await priya.getByRole("link", { name: "Leave this ride" }).click();
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await priya.waitForTimeout(600);
  expect(await db.$count(formerMembers)).toBe(0);
  // A moment later, it works.
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();
});

test("two devices: whoever has left on one of them can press Leave on the other one, and nothing goes wrong", async ({ as }) => {
  const priya = await as("Priya");
  const id = await groupOf(["Priya", "Rohan"]);
  await openQuestion(priya, id);
  await leaveGroup(person("Priya").id, id);
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();
  expect(await db.$count(formerMembers)).toBe(1);
});

test("without a connection, the question stays, says so, and works afterwards. A lost answer does no harm", async ({ as }) => {
  const priya = await as("Priya");
  const id = await groupOf(["Priya"]);
  await openQuestion(priya, id);
  await priya.context().setOffline(true);
  await button(priya, "Leave").click();
  await expect(priya.getByText(noConnection)).toBeVisible();
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await priya.context().setOffline(false);
  // The server gets this one, but its answer never arrives.
  await priya.route("**/api/groups/*/leave", (route) => route.fetch().then(() => route.abort()), { times: 1 });
  await button(priya, "Leave").click();
  await expect(priya.getByText(noConnection)).toBeVisible();
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();
  expect(await db.$count(formerMembers)).toBe(1);
});

test("on a slow connection, the page does not go blank between the question and the group", async ({ as }) => {
  const priya = await as("Priya");
  const id = await groupOf(["Priya"]);
  await openQuestion(priya, id);
  await priya.route(`**${groupPath(id)}?*`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    await route.continue();
  });
  await priya.evaluate(() => {
    const seen = Object.assign(window, { blank: 0, looks: 0 });
    const look = () => {
      seen.looks++;
      // For a moment, it can say "Loading…", as after every link.
      if (!document.querySelector("main")!.innerText.trim()) seen.blank++;
      requestAnimationFrame(look);
    };
    look();
  });
  await button(priya, "Leave").click();
  await expect(button(priya, "Leaving…")).toBeVisible();
  await expect(heading(priya, "You left this ride")).toBeVisible();
  const [blank, looks] = await priya.evaluate(() => {
    const seen = window as unknown as { blank: number; looks: number };
    return [seen.blank, seen.looks] as const;
  });
  expect(looks).toBeGreaterThan(20);
  expect(blank, "moments without content").toBe(0);
});

test("REQ-20: the question is only for members. Everyone else is led to the group, and learns no names", async ({ as }) => {
  const rohan = await as("Rohan");
  const id = await groupOf(["Priya"]);
  const sent = await (await rohan.request.get(leavePath(id))).text();
  await rohan.goto(leavePath(id));
  await expect(rohan).toHaveURL(groupPath(id));
  expect(sent + (await rohan.content())).not.toContain("Priya Nair");
  await rohan.goto(leavePath("no-such-group"));
  await expect(heading(rohan, "Page not found")).toBeVisible();
});

test("in the last hour, the question says that joining again is not possible, and after departure there is none", async ({ as }) => {
  const priya = await as("Priya");
  const id = await groupOf(["Priya"]);
  const leaves = (inMinutes: number) => db.update(groups).set({ departsAt: new Date(Date.now() + inMinutes * minute) }).where(eq(groups.id, id));
  await leaves(40);
  await openQuestion(priya, id);
  await expect(priya.getByText("You won’t be able to join again, because the ride leaves in less than an hour.")).toBeVisible();
  await leaves(-1);
  await button(priya, "Leave").click();
  await expect(priya.getByText("This ride has already left.")).toBeVisible();
  await priya.goto(groupPath(id));
  await expect(heading(priya, "Have a good trip!")).toBeVisible();
  await expect(priya.getByRole("link", { name: /Leave|Cancel/ })).toHaveCount(0);
});

test("TEST-83: the new pages fit at every width, also with long names", async ({ as }) => {
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  const long = `V${"enkatasubramanian".repeat(3)}`.slice(0, settings.signUp.maxNameLength);
  const place = { ...tripAt(0).place, name: "https://maps.example/".padEnd(settings.text.maxPlaceName, "a") };
  await db.update(users).set({ name: long }).where(eq(users.id, person("Priya").id));
  try {
    const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), place, seats: 4, fare: 12_345 });
    await joinGroup(person("Priya").id, id);
    const fits = async (page: Page, address: string, title: string) => {
      await page.goto(address);
      await expect(heading(page, title)).toBeVisible();
      for (const width of [320, 360, 640, 768, 1280]) {
        await page.setViewportSize({ width, height: 700 });
        await test.step(`${title} at ${width} pixels`, () => expectToFit(page));
      }
    };
    await fits(meera, leavePath(id), "Leave this ride?");
    await fits(priya, groupPath(id), "You’re in!");
    await leaveGroup(person("Meera").id, id);
    await fits(meera, groupPath(id), "You left this ride");
    await fits(priya, leavePath(id), "Cancel this ride?");
    await leaveGroup(person("Priya").id, id);
    await fits(meera, groupPath(id), "This ride was cancelled");
    await fits(meera, NOTIFICATIONS_PATH, "Notifications");
  } finally {
    await db.update(users).set({ name: person("Priya").name }).where(eq(users.id, person("Priya").id));
  }
});

test("with the keyboard alone, someone can leave, and reads what happened", async ({ as }) => {
  const priya = await as("Priya");
  const id = await groupOf(["Priya"]);
  await priya.goto(groupPath(id));
  await priya.getByRole("link", { name: "Leave this ride" }).press("Enter");
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await priya.waitForTimeout(600);
  await expect(button(priya, "Leave")).toBeEnabled();
  await priya.getByRole("link", { name: "Keep my seat" }).focus();
  await priya.keyboard.press("Tab");
  await expect(button(priya, "Leave")).toBeFocused();
  await priya.keyboard.press("Enter");
  await expect(heading(priya, "You left this ride")).toBeVisible();
});
