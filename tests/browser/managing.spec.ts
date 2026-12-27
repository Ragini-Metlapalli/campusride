import { expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { noConnection } from "@/messages";
import { bookingPath, cancelPath, changePath, groupPath, leavePath, NOTIFICATIONS_PATH, removePath, switchPath, TRIPS_PATH } from "@/rules/paths";
import { day, formatLongDay, hour, minute, toIndianTime } from "@/rules/time";
import { draftOf } from "@/rules/trip-address";
import { db } from "@/server/db";
import { formerMembers, groups, requests, users } from "@/server/db/schema";
import { askToJoin, createGroup, joinGroup } from "@/server/groups";
import { leaveGroup } from "@/server/leaving";
import { cancelGroup, changeGroup, removeMember, setBooking } from "@/server/managing";
import { settings } from "@/settings";
import { test } from "../steps/devices";
import { expectToFit } from "../steps/fit";
import { ask, bookingStatus, chooseBooking, join, memberOf, openResults, resetGroups, tripAt } from "../steps/groups";
import { person } from "../steps/people";
import { answerSpots, placeField, pushPin } from "../steps/places";
import { pressAsSoonAs, tapImpatiently } from "../steps/taps";
import { nextUpdate } from "../steps/updates";

/* What an organiser can do with a group (REQ-11 and REQ-13), and giving up one ride for another (REQ-9). */

test.beforeEach(resetGroups);

const main = (page: Page) => page.getByRole("main");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string | RegExp) => main(page).getByRole("link", { name });
const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { name, exact: true });
const id = (name: string) => person(name).id;
/** One of the numbers of seats in the form. The bell can show the same number. */
const seat = (page: Page, count: number) => page.getByRole("group", { name: "Seats, including yours" }).getByText(String(count), { exact: true });
/** Nobody reads a question in less than half a second, so its button does not react before. */
const read = (page: Page) => page.waitForTimeout(600);

/** A group of Meera's with these members, in 40 days, so that it clashes with nothing. */
async function groupOf(others: string[], changes: Partial<Parameters<typeof createGroup>[1]> = {}) {
  const groupId = await createGroup(id("Meera"), { ...tripAt(40 * day), seats: 4, ...changes });
  for (const name of others) await memberOf(groupId, name, tripAt(40 * day));
  return groupId;
}
const saved = async (groupId: string) => (await db.select().from(groups).where(eq(groups.id, groupId)))[0]!;
const gone = (groupId: string) => db.$count(formerMembers, eq(formerMembers.groupId, groupId));
const waiting = (groupId: string) => db.$count(requests, and(eq(requests.groupId, groupId), eq(requests.status, "waiting")));


test("an organiser finds everything in one place, and a member only what concerns them", async ({ as }) => {
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  const groupId = await groupOf([]);
  await meera.goto(groupPath(groupId));
  const card = meera.locator("section").filter({ has: heading(meera, "Manage your ride") });
  await expect(card.getByRole("link")).toHaveText([/^Edit this ride.*Time, places, seats, and fare/, /^Cancel this ride/]);
  await joinGroup(id("Priya"), groupId);
  await meera.reload();
  await expect(card.getByRole("link")).toHaveText([/^Update booking status/, /^Edit this ride\s*Seats and fare/, /^Remove someone/, /^Leave this ride/, /^Cancel this ride/]);
  await priya.goto(groupPath(groupId));
  await expect(heading(priya, "Manage your ride")).toHaveCount(0);
  await expect(link(priya, /Leave this ride/)).toBeVisible();
  await expect(link(priya, /Remove|Edit|Cancel this|book/)).toHaveCount(0);
});

test("TEST-64: cancelling names whose ride it is, and they find the trip in My trips, marked as cancelled", async ({ as }) => {
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  const groupId = await groupOf(["Priya", "Rohan"], { joining: "approval", fare: 1_200 });
  await askToJoin(id("Ananya"), groupId);
  await meera.goto(groupPath(groupId));
  await link(meera, /Cancel this ride/).click();
  await expect(heading(meera, "Cancel this ride?")).toBeVisible();
  await expect(meera.getByText("Priya Nair and Rohan Mehta will lose their seats and be notified.")).toBeVisible();
  await expect(meera.getByText("Ananya Rao asked to join and will also be notified.")).toBeVisible();
  await read(meera);
  await button(meera, "Cancel ride").click();
  await expect(heading(meera, "This ride was cancelled")).toBeVisible();

  await priya.goto(TRIPS_PATH);
  const trip = priya.getByRole("listitem").filter({ hasText: "Cancelled" });
  await expect(trip).toContainText("Kempegowda International Airport");
  await expect(trip).not.toContainText(/seats|₹/);
  await trip.getByRole("link").click();
  await expect(heading(priya, "This ride was cancelled")).toBeVisible();
  await meera.goto(TRIPS_PATH);
  await expect(meera.getByRole("listitem").filter({ hasText: "Cancelled" })).toContainText("You managed this ride");
  // Not even the address brings back a question.
  for (const path of [cancelPath, removePath, changePath, bookingPath]) {
    await meera.goto(path(groupId));
    await expect(meera).toHaveURL(groupPath(groupId));
  }
});

test("if someone joins while the organiser reads the question, they are asked again, and a second tap does not answer it", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya"]);
  await meera.goto(cancelPath(groupId));
  await read(meera);
  await joinGroup(id("Rohan"), groupId);
  await pressAsSoonAs(meera, "Cancel ride", "Do you still want to cancel?");
  await button(meera, "Cancel ride").click();
  const question = meera.getByText("Someone else has just joined. Priya Nair and Rohan Mehta will lose their seats. Do you still want to cancel?");
  await expect(question).toBeVisible();
  // The page itself names both as well, once it is up to date.
  await expect(meera.getByText("Priya Nair and Rohan Mehta will lose their seats and be notified.")).toBeVisible();
  await read(meera);
  expect((await saved(groupId)).status).toBe("active");
  await expect(question).toBeVisible();
  await button(meera, "Cancel ride").click();
  await expect(heading(meera, "This ride was cancelled")).toBeVisible();
});

test("TEST-63: the organiser chooses whom to remove. That person is out, reads it, and cannot come back", async ({ as }) => {
  const [meera, rohan] = [await as("Meera"), await as("Rohan")];
  const groupId = await groupOf(["Priya", "Rohan"]);
  await meera.goto(groupPath(groupId));
  await link(meera, /Remove someone/).click();
  await expect(heading(meera, "Remove someone")).toBeVisible();
  // Nobody is chosen in advance, and the organiser is not in the list.
  await expect(meera.getByRole("radio")).toHaveCount(2);
  await expect(meera.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(button(meera, "Remove someone")).toBeDisabled();
  await meera.getByText("Rohan Mehta").click();
  await read(meera);
  await button(meera, "Remove Rohan Mehta").click();
  await expect(meera).toHaveURL(groupPath(groupId));
  await expect(main(meera).getByText("Rohan Mehta")).toHaveCount(0);
  await expect(meera.getByRole("img", { name: "2 of 4 seats taken" })).toBeVisible();

  await rohan.goto(TRIPS_PATH);
  await rohan.getByRole("listitem").filter({ hasText: "Removed" }).getByRole("link").click();
  await expect(heading(rohan, "You were removed from this ride")).toBeVisible();
  await expect(rohan.getByRole("button", { name: /join/i })).toHaveCount(0);
  await expect(main(rohan).getByText("Priya Nair")).toHaveCount(0);
  await rohan.goto(NOTIFICATIONS_PATH);
  await expect(rohan.getByRole("listitem").first()).toContainText("Meera Iyer removed you from this ride");
  // With only one person left to choose from, there is no list.
  await meera.goto(removePath(groupId));
  await expect(heading(meera, "Remove Priya Nair?")).toBeVisible();
  await expect(meera.getByRole("radio")).toHaveCount(0);
});

for (const width of [320, 360, 390, 412, 600, 768, 820, 1024, 1280]) {
  test(`at ${width} pixels, no other member is ever removed by one tap more, and nothing moves while choosing`, async ({ as }) => {
    const meera = await as("Meera");
    await meera.setViewportSize({ width, height: 900 });
    const groupId = await groupOf(["Priya", "Rohan", "Ananya", "Divya"], { seats: 6, joining: "approval" });
    await askToJoin(id("Arjun"), groupId);
    await meera.goto(removePath(groupId));
    await meera.addStyleTag({ content: "body { overflow-anchor: none }" });
    await expect(meera.getByRole("radio").first()).toBeEnabled();
    const places = () => meera.locator("main label, main button, main a").evaluateAll((all) => all.map((each) => JSON.stringify(each.getBoundingClientRect())));
    const before = await places();
    for (const name of ["Ananya Rao", "Priya Nair"]) {
      await meera.getByText(name).click();
      expect(await places(), name).toEqual(before);
    }
    await read(meera);
    await tapImpatiently(meera, "Remove Priya Nair");
    await expect(meera).toHaveURL(new RegExp(`${groupPath(groupId)}(/|$)`));
    // Nor is someone who still waits for an answer accepted or declined by it.
    expect([await gone(groupId), await waiting(groupId)]).toEqual([1, 1]);
    // On the page of the group, taps go nowhere that changes anything, wherever they land.
    await meera.goto(groupPath(groupId));
    await expect(meera.getByRole("img", { name: "4 of 6 seats taken" })).toBeVisible();
  });
}

test("someone who left while the organiser was choosing: the organiser reads that, and nobody else is touched", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya", "Rohan"]);
  await meera.goto(removePath(groupId));
  await meera.getByText("Rohan Mehta").click();
  await read(meera);
  await leaveGroup(id("Rohan"), groupId);
  await button(meera, "Remove Rohan Mehta").click();
  await expect(meera.getByText("Rohan Mehta has already left your ride.")).toBeVisible();
  // It names him, so it is still true when she chooses somebody else.
  await meera.getByText("Priya Nair").click();
  await expect(meera.getByText("Rohan Mehta has already left your ride.")).toBeVisible();
  expect(await gone(groupId)).toBe(1);
});

test("a choice made before the page had finished loading does nothing, and the next one counts", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya", "Rohan"]);
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await meera.route("**/_next/static/**/*.js*", (route) => released.then(() => route.continue()));
  await meera.goto(removePath(groupId), { waitUntil: "commit" });
  await expect(meera.getByText("Rohan Mehta")).toBeVisible();
  await meera.getByText("Rohan Mehta").click({ force: true });
  await expect(meera.getByRole("radio", { checked: true })).toHaveCount(0);
  release();
  await expect(meera.getByRole("radio").first()).toBeEnabled();
  await meera.getByText("Rohan Mehta").click();
  await expect(button(meera, "Remove Rohan Mehta")).toBeEnabled();
});

test("TEST-57: an organiser who is alone changes the time, the place, the seats, and the fare", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf([], { fare: 1_200 });
  await meera.goto(groupPath(groupId));
  await link(meera, /^Edit this ride/).click();
  await expect(heading(meera, "Edit this ride")).toBeVisible();
  const time = toIndianTime(new Date((await saved(groupId)).departsAt.getTime() + 2 * hour));
  await meera.getByLabel("Date").fill(time.date);
  await meera.getByLabel("Time").fill(time.time);
  await placeField(meera).fill("yesvantpur");
  await meera.getByRole("option", { name: "Yesvantpur Junction" }).click();
  await seat(meera, 3).click();
  await meera.getByLabel("Total fare").fill("₹1,500");
  // Half filled in, it is still so after a look at something else.
  await meera.getByRole("link", { name: "My trips" }).click();
  await expect(heading(meera, "My trips")).toBeVisible();
  await meera.goBack();
  await expect(meera.getByLabel("Time")).toHaveValue(time.time);
  await expect(meera.getByLabel("Total fare")).toHaveValue("₹1,500");
  await expect(placeField(meera)).toHaveValue("Yesvantpur Junction");
  await button(meera, "Save").dblclick();
  await expect(meera).toHaveURL(groupPath(groupId));
  await expect(meera.getByRole("img", { name: "1 of 3 seats taken" })).toBeVisible();
  await expect(meera.getByText("Your share: about ₹1,500")).toBeVisible();
  await expect(meera.getByRole("heading", { level: 1 })).toHaveText("Ride to Yesvantpur Junction");
  expect(toIndianTime((await saved(groupId)).departsAt)).toEqual(time);
  // Back does not lead to a form with old values.
  await meera.goBack();
  await expect(meera).not.toHaveURL(changePath(groupId));
});

test("TEST-113: whoever moves the pin of their ride changes its place, and others find it under the name that it has then", async ({ as }) => {
  const airport = "Kempegowda International Airport";
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  const groupId = await groupOf([]);
  const results = async () => {
    await openResults(priya, draftOf(tripAt(40 * day)));
    return priya.getByRole("listitem").filter({ hasText: "Meera Iyer" });
  };

  // Still at the airport: the name says where exactly, and a search for the airport finds the ride.
  await answerSpots(meera, () => ({ landmark: "Terminal 2" }));
  await meera.goto(changePath(groupId));
  await pushPin(meera, `Terminal 2, ${airport}`, "ArrowRight", 6);
  await button(meera, "Save").click();
  await expect(heading(meera, `Ride to Terminal 2, ${airport}`)).toBeVisible();
  await expect(await results()).toContainText("500 m from where you’re going");

  // Far away from it: another name, and nobody who wants to go to the airport gets this ride.
  await answerSpots(meera, () => ({ address: "B B Road, Devanahalli" }));
  await meera.goto(changePath(groupId));
  await pushPin(meera, "B B Road, Devanahalli", "ArrowLeft", 40);
  await button(meera, "Save").click();
  await expect(heading(meera, "Ride to B B Road, Devanahalli")).toBeVisible();
  expect((await saved(groupId)).placeName).toBe("B B Road, Devanahalli");
  await expect(await results()).toHaveCount(0);
});

test("TEST-113: for a place that is not a common one, the name follows the pin as well", async ({ as }) => {
  const meera = await as("Meera");
  const mall = { name: "Phoenix Marketcity", latitude: 12.9973, longitude: 77.6963 };
  const groupId = await groupOf([], { place: mall });
  const spot = { landmark: "Gate 3", address: "Whitefield Road, Mahadevapura" };
  for (const name of [`Gate 3, ${mall.name}`, spot.address]) {
    await answerSpots(meera, () => spot);
    await meera.goto(changePath(groupId));
    await pushPin(meera, name, "ArrowRight", 5);
    await button(meera, "Save").click();
    await expect(heading(meera, `Ride to ${name}`)).toBeVisible();
    expect((await saved(groupId)).placeName).toBe(name);
  }
});

test("Save before the name is there: the ride gets the one that can be seen, and the reason for a no stays", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf([]);
  await answerSpots(meera, async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { address: "B B Road, Devanahalli" };
  });
  await meera.goto(changePath(groupId));
  const no = "You already have a ride around that time.";
  await meera.route("**/api/groups/*/change", (route) => route.fulfill({ status: 409, json: { message: no } }));
  await meera.getByRole("application", { name: /^Pin/ }).focus();
  for (let steps = 0; steps < 14; steps++) await meera.keyboard.press("Shift+ArrowLeft");
  await meera.waitForTimeout(400);
  await button(meera, "Save").click();
  await expect(meera.getByText(no)).toBeVisible();
  await meera.waitForTimeout(1_000);
  await expect(meera.getByText(no)).toBeVisible();

  await meera.unroute("**/api/groups/*/change");
  await button(meera, "Save").click();
  await expect(heading(meera, "Ride to 1.1 km from Kempegowda International Airport")).toBeVisible();
});

test("TEST-61 and TEST-62: what is wrong is said next to its field, and the form keeps the input", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya"], { fare: 1_200 });
  await meera.goto(changePath(groupId));
  // Others are in, so the trip is only shown.
  await expect(meera.getByText("Others have joined, so the time and places can’t be changed.")).toBeVisible();
  await expect(meera.getByLabel(/^(Date|Time|Where)/)).toHaveCount(0);
  await seat(meera, 2).click();
  // One more joins while she fills in the form.
  await joinGroup(id("Rohan"), groupId);
  await meera.getByLabel("Total fare").fill("a lot");
  await button(meera, "Save").click();
  await expect(meera.getByText("Enter a whole amount from ₹1 to ₹50,000, or leave it empty.")).toBeVisible();
  await meera.getByLabel("Total fare").fill("");
  await button(meera, "Save").click();
  await expect(meera.getByText("3 people are already in, so choose at least 3 seats.")).toBeVisible();
  await expect(meera.getByText("Please check the marked fields.")).toBeVisible();
  await seat(meera, 5).click();
  await expect(meera.getByText(/Please check the marked fields|3 people are already in/)).toHaveCount(0);
  await button(meera, "Save").click();
  await expect(meera.getByRole("img", { name: "3 of 5 seats taken" })).toBeVisible();
  await expect(main(meera).getByText("₹")).toHaveCount(0);
  // From now on, fewer seats than people are not offered any more.
  await meera.goto(changePath(groupId));
  await expect(meera.getByRole("group", { name: "Seats, including yours" }).getByRole("radio")).toHaveCount(4);
  await expect(seat(meera, 2)).toHaveCount(0);

  const alone = await createGroup(id("Meera"), { ...tripAt(60 * day), seats: 4 });
  await meera.goto(changePath(alone));
  const soon = toIndianTime(new Date(Date.now() + 10 * minute));
  await meera.getByLabel("Date").fill(soon.date);
  await meera.getByLabel("Time").fill(soon.time);
  await button(meera, "Save").click();
  await expect(meera.getByText("That’s too soon for others to join. Choose a time more than an hour from now.")).toBeVisible();
  // TEST-58: another ride of hers is in the way, and she gets there.
  const clash = toIndianTime(new Date((await saved(groupId)).departsAt.getTime() + hour));
  await meera.getByLabel("Date").fill(clash.date);
  await meera.getByLabel("Time").fill(clash.time);
  await button(meera, "Save").click();
  await expect(meera.getByText(/^You already have a ride around that time/)).toBeVisible();
  await meera.getByRole("link", { name: "View that ride" }).click();
  await expect(meera).toHaveURL(groupPath(groupId));
});

test("someone joins while the organiser changes the time: the trip is locked, and the rest can still be saved", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf([]);
  await meera.goto(changePath(groupId));
  await expect(meera.getByLabel("Time")).toBeVisible();
  await meera.getByLabel("Time").fill("05:15");
  await seat(meera, 5).click();
  await joinGroup(id("Priya"), groupId);
  const before = (await saved(groupId)).departsAt;
  await button(meera, "Save").click();
  await expect(meera.getByText("Others have joined, so the time and places can’t be changed.").first()).toBeVisible();
  await expect(meera.getByLabel("Time")).toHaveCount(0);
  await button(meera, "Save").click();
  await expect(meera.getByRole("img", { name: "2 of 5 seats taken" })).toBeVisible();
  expect((await saved(groupId)).departsAt).toEqual(before);
});

test("tapping Save again and again answers nobody who has asked to join", async ({ as }) => {
  test.slow();
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya"], { fare: 500, joining: "approval" });
  for (const name of ["Rohan", "Arjun"]) await askToJoin(id(name), groupId);
  for (const width of [320, 360, 390, 412, 768, 1280]) {
    await meera.setViewportSize({ width, height: 740 });
    await meera.goto(changePath(groupId));
    await meera.getByLabel("Total fare").fill(String(1_000 + width));
    await tapImpatiently(meera, "Save");
    expect([(await saved(groupId)).fare, await waiting(groupId)], `${width} pixels wide`).toEqual([1_000 + width, 2]);
  }
});

test("the form for changes keeps what was entered before the page had finished loading", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf([], { fare: 600 });
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await meera.route("**/_next/static/**/*.js*", (route) => released.then(() => route.continue()));
  await meera.goto(changePath(groupId), { waitUntil: "commit" });
  await seat(meera, 5).click();
  await meera.getByLabel("Total fare").fill("900");
  await expect(button(meera, "Save")).toBeDisabled();
  release();
  await expect(button(meera, "Save")).toBeEnabled();
  await button(meera, "Save").click();
  await expect(meera.getByRole("img", { name: "1 of 5 seats taken" })).toBeVisible();
  expect((await saved(groupId)).fare).toBe(900);
});

test("if only the time was changed when someone joins, the seats and the fare stay as they are", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf([], { fare: 1_200 });
  await meera.goto(changePath(groupId));
  await meera.getByLabel("Time").fill("05:15");
  await joinGroup(id("Priya"), groupId);
  await button(meera, "Save").click();
  await expect(meera.getByText("Others have joined, so the time and places can’t be changed.").first()).toBeVisible();
  await expect(meera.getByRole("radio", { name: "4" })).toBeChecked();
  await expect(meera.getByLabel("Total fare")).toHaveValue("1200");
});

test("TEST-70: the organiser starts to book, everyone sees the numbers, and nobody else can join", async ({ as }) => {
  const [meera, priya, rohan] = [await as("Meera"), await as("Priya"), await as("Rohan")];
  const groupId = await groupOf(["Priya"], { joining: "approval" });
  await ask(rohan, groupPath(groupId));
  await meera.goto(groupPath(groupId));
  await expect(bookingStatus(meera, "Not booked yet")).toBeVisible();
  await link(meera, /^Update booking status/).click();
  await expect(heading(meera, "Update booking status")).toBeVisible();
  await expect(button(meera, "Save")).toBeDisabled();
  await read(meera);
  await chooseBooking(meera, "Booking in progress");
  await expect(meera.getByText("Rohan Mehta asked to join. Once booking starts, they can’t join any more, and they’ll be notified.")).toBeVisible();
  // Whoever chooses something themselves can press the button at once.
  await button(meera, "Save").click();
  await expect(bookingStatus(meera, "Booking in progress")).toBeVisible();
  await expect(heading(meera, "You’re booking this ride")).toBeVisible();
  await expect(meera.getByRole("link", { name: "Chat with Priya Nair on WhatsApp" })).toBeVisible();

  await rohan.reload();
  await expect(heading(rohan, "This ride is closed")).toBeVisible();
  await expect(rohan.getByRole("button", { name: "Request to join" })).toHaveCount(0);
  await priya.goto(groupPath(groupId));
  await expect(heading(priya, "Meera Iyer is booking this ride")).toBeVisible();
  await priya.goto(TRIPS_PATH);
  await expect(priya.getByRole("listitem").first()).toContainText("Booking in progress");
  await expect(priya.getByRole("listitem").first()).not.toContainText("seats left");

  // Leaving now comes with a warning.
  await priya.goto(groupPath(groupId));
  await link(priya, /Leave this ride/).click();
  await expect(priya.getByText("Booking has already started.")).toBeVisible();
  await read(priya);
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();
  // Alone again, Meera can open it for others.
  await meera.reload();
  await expect(heading(meera, "Nobody else is in your ride")).toBeVisible();
  await link(meera, /^Update booking status/).click();
  await chooseBooking(meera, "Not booked yet");
  await read(meera);
  await button(meera, "Save").click();
  await expect(bookingStatus(meera, "Not booked yet")).toBeVisible();
  await rohan.reload();
  await expect(rohan.getByRole("button", { name: "Request to join" })).toBeVisible();
});

test("an organiser reads about the booking before they leave, with others in the ride as well as alone", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya"]);
  await setBooking(id("Meera"), groupId, "booking");
  await meera.goto(leavePath(groupId));
  await expect(meera.getByText("Booking has already started.")).toBeVisible();
  await setBooking(id("Meera"), groupId, "booked");
  await meera.reload();
  await expect(meera.getByText("This ride is already booked. Share the booking details with Priya Nair before you leave.")).toBeVisible();
  await leaveGroup(id("Priya"), groupId, { booking: "booked", outcome: "seat" });
  await meera.reload();
  await expect(heading(meera, "Cancel this ride?")).toBeVisible();
  await expect(meera.getByText("If a cab or an auto is already booked, cancel that booking as well.")).toBeVisible();

  // Nobody else is in it, so nobody would be told about a new status either.
  await meera.goto(bookingPath(groupId));
  await expect(meera.getByText("Book a cab or an auto in any app, then update the status here.", { exact: true })).toBeVisible();

  await meera.goto(groupPath(groupId));
  await expect(meera.getByText(/^New people can’t join, because booking has started\. To let them join, change the booking status/)).toBeVisible();
  // In the last hour, that would not let anyone in, so nobody is told to do it.
  await db.update(groups).set({ departsAt: new Date(Date.now() + 40 * minute) }).where(eq(groups.id, groupId));
  await meera.reload();
  await expect(meera.getByText("New people can’t join any more, because the ride leaves in less than an hour.")).toBeVisible();
});

test("TEST-56: whoever takes over a booked ride reads that it may be booked already", async ({ as }) => {
  const priya = await as("Priya");
  const groupId = await groupOf(["Priya", "Rohan"]);
  await setBooking(id("Meera"), groupId, "booked");
  await leaveGroup(id("Meera"), groupId, { booking: "booked", outcome: "handover" });
  await priya.goto(groupPath(groupId));
  await expect(heading(priya, "You manage this ride now")).toBeVisible();
  await expect(priya.getByText(/^Update the status if it’s already booked, or once you’ve booked it\./)).toBeVisible();
  await expect(bookingStatus(priya, "Booking in progress")).toBeVisible();
  // Alone, she reads it as well.
  await leaveGroup(id("Rohan"), groupId, { booking: "booking", outcome: "seat" });
  await priya.reload();
  await expect(priya.getByText(/^It may already be booked, so check that first\. New people can’t join, because booking has started\./)).toBeVisible();
});

test("TEST-54: if the booking starts while someone reads the question, they are asked again with the warning", async ({ as }) => {
  const priya = await as("Priya");
  const groupId = await groupOf(["Priya"]);
  await priya.goto(groupPath(groupId));
  await link(priya, /Leave this ride/).click();
  await expect(heading(priya, "Leave this ride?")).toBeVisible();
  await read(priya);
  await setBooking(id("Meera"), groupId, "booked");
  await button(priya, "Leave").click();
  await expect(priya.getByText("This ride has just changed. Do you still want to leave?")).toBeVisible();
  await expect(priya.getByText("This ride is already booked.")).toBeVisible();
  expect(await gone(groupId)).toBe(0);
  await read(priya);
  await button(priya, "Leave").click();
  await expect(heading(priya, "You left this ride")).toBeVisible();
});

test("TEST-49: someone finds a better ride in the results, reads what happens to the old one, and switches in one step", async ({ as }) => {
  const [rohan, arjunsCab, karthiksCab] = [await as("Rohan"), "demo-airport-after-midnight", "demo-airport-evening"];
  await joinGroup(id("Rohan"), arjunsCab);
  await openResults(rohan);
  await rohan.getByRole("listitem").filter({ hasText: "10:15 pm" }).getByRole("link").click();
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
  await link(rohan, "Switch to this ride").click();
  await expect(heading(rohan, "Switch to this ride?")).toBeVisible();
  await expect(rohan.getByText(/^You’ll leave your current ride with Arjun Menon \(.+12:30.am\) and join this one\.$/)).toBeVisible();
  await expect(rohan.getByText(/^Others in this ride will see your name\./)).toBeVisible();
  await read(rohan);
  await button(rohan, "Switch").click();
  await expect(heading(rohan, "You’re in!")).toBeVisible();
  await expect(rohan).toHaveURL(groupPath(karthiksCab));
  await rohan.goto(TRIPS_PATH);
  await expect(rohan.getByRole("listitem").filter({ hasText: "10:15 pm" })).toBeVisible();
  await expect(rohan.getByRole("listitem").filter({ hasText: "12:30 am" })).toHaveCount(0);
});

test("TEST-50: if the new ride is full by then, the student reads why, and still has the old one", async ({ as }) => {
  const rohan = await as("Rohan");
  await joinGroup(id("Rohan"), "demo-airport-after-midnight");
  const small = await createGroup(id("Ananya"), { ...tripAt(0), departsAt: new Date((await saved("demo-airport-after-midnight")).departsAt.getTime() - hour), seats: 2 });
  await rohan.goto(switchPath(small));
  await expect(rohan.getByText(/You’d take the last seat/)).toBeVisible();
  await read(rohan);
  await joinGroup(id("Priya"), small);
  await button(rohan, "Switch").click();
  await expect(rohan.getByText("This ride just filled up. You still have your current ride.")).toBeVisible();
  await rohan.getByRole("link", { name: "Keep my ride" }).click();
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
  await expect(link(rohan, "Switch to this ride")).toHaveCount(0);
});

test("REQ-6: whoever switches sees everything about the new ride, also when it changes at that moment", async ({ as }) => {
  const rohan = await as("Rohan");
  const [, target] = [await groupOf(["Rohan"]), await createGroup(id("Divya"), { ...tripAt(40 * day), seats: 4, fare: 600 })];
  await rohan.goto(switchPath(target));
  await expect(rohan.getByText("With Divya Shetty · 3 seats left · Your share: about ₹300", { exact: true })).toBeVisible();
  await read(rohan);
  await changeGroup(id("Divya"), target, { fare: 3_000, seats: 5 });
  await button(rohan, "Switch").click();
  await expect(rohan.getByText("This ride has just changed. Check the new details, then try again.")).toBeVisible();
  await expect(rohan.getByText("With Divya Shetty · 4 seats left · Your share: about ₹1,500", { exact: true })).toBeVisible();
  await read(rohan);
  await button(rohan, "Switch").click();
  await expect(heading(rohan, "You’re in!")).toBeVisible();
});

test("TEST-52: a ride between two others is for the same trip as both, and the question names both", async ({ as }) => {
  const rohan = await as("Rohan");
  const [first, second, between] = [
    await groupOf(["Rohan"]),
    await createGroup(id("Divya"), { ...tripAt(41 * day), seats: 4 }),
    await createGroup(id("Ananya"), { ...tripAt(40 * day + 12 * hour), seats: 4 }),
  ];
  await joinGroup(id("Rohan"), second);
  await rohan.goto(switchPath(between));
  for (const name of ["Meera Iyer", "Divya Shetty"]) await expect(rohan.getByText(new RegExp(`^You’ll leave your current ride with ${name} `))).toBeVisible();
  await read(rohan);
  await button(rohan, "Switch").click();
  await expect(heading(rohan, "You’re in!")).toBeVisible();
  expect([await gone(first), await gone(second)]).toEqual([1, 1]);
});

test("TEST-53: if the old ride is cancelled while someone reads the question, it is only about joining", async ({ as }) => {
  const rohan = await as("Rohan");
  const [ride, target] = [await groupOf(["Rohan"]), await createGroup(id("Divya"), { ...tripAt(40 * day), seats: 4 })];
  await rohan.goto(switchPath(target));
  await expect(heading(rohan, "Switch to this ride?")).toBeVisible();
  await read(rohan);
  await cancelGroup(id("Meera"), ride, [id("Rohan")]);
  await button(rohan, "Switch").click();
  await expect(rohan.getByText("You’re not in your other ride any more. Do you still want to join this one?")).toBeVisible();
  await expect(heading(rohan, "Join this ride?")).toBeVisible();
  await expect(rohan.getByText("You don’t have another ride for this trip.")).toBeVisible();
  await read(rohan);
  await button(rohan, "Join").click();
  await expect(heading(rohan, "You’re in!")).toBeVisible();
});

test("tapping Switch again and again: one new ride, and nothing else", async ({ as }) => {
  const rohan = await as("Rohan");
  for (const [index, width] of [360, 1280].entries()) {
    await rohan.setViewportSize({ width, height: 740 });
    const trip = tripAt((50 + index * 3) * day);
    const [own, target] = [await createGroup(id("Rohan"), { ...trip, seats: 4 }), await createGroup(id("Divya"), { ...trip, seats: 4 })];
    await rohan.goto(switchPath(target));
    await expect(rohan.getByText(/^Your current ride \(.+\) will be cancelled, because nobody else is in it\.$/)).toBeVisible();
    await read(rohan);
    await tapImpatiently(rohan, "Switch");
    await rohan.goto(groupPath(target));
    await expect(heading(rohan, "You’re in!")).toBeVisible();
    expect([(await saved(own)).status, await gone(target)]).toEqual(["cancelled", 0]);
  }
});

test("creating an own ride while having one asks once, and the old seat is free afterwards", async ({ as }) => {
  const rohan = await as("Rohan");
  await joinGroup(id("Rohan"), "demo-airport-after-midnight");
  await openResults(rohan);
  await rohan.getByRole("link", { name: "Create a ride" }).click();
  await button(rohan, "Create ride").click();
  await expect(rohan.getByText(/^You already have a ride for this trip\. You’ll leave your current ride with Arjun Menon .+ and create a new one\./)).toBeVisible();
  expect((await saved("demo-airport-after-midnight")).status).toBe("active");
  await read(rohan);
  await button(rohan, "Switch to my new ride").click();
  await expect(heading(rohan, "Others can join your ride")).toBeVisible();
  await rohan.goto(groupPath("demo-airport-after-midnight"));
  await expect(heading(rohan, "You left this ride")).toBeVisible();
});

test("TEST-28: a change shows on the open page, says so, and a tap that is on its way does not count for it", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const groupId = await groupOf([], { fare: 600 });
  await rohan.goto(groupPath(groupId));
  await expect(button(rohan, "Join this ride")).toBeEnabled();
  // First, a press on a page that is a moment behind.
  await changeGroup(id("Meera"), groupId, { fare: 1_200 });
  await pressAsSoonAs(rohan, "Join this ride", "Your share: about ₹600");
  await join(rohan);
  await expect(rohan.getByText(/^This ride has just changed\. Check the new details, then try again/)).toBeVisible();
  await expect(rohan.getByText("Your share: about ₹600")).toBeVisible();
  await rohan.waitForTimeout(600);
  await expect(heading(rohan, "You’re in!")).toHaveCount(0);

  // Then an update that arrives by itself.
  const newDay = formatLongDay(tripAt(41 * day).departsAt, new Date());
  await changeGroup(id("Meera"), groupId, { departure: tripAt(41 * day).departsAt });
  await pressAsSoonAs(rohan, "Join this ride", newDay);
  await rohan.clock.runFor(10_000);
  await expect(rohan.getByText(newDay, { exact: true })).toBeVisible();
  await rohan.waitForTimeout(600);
  await expect(heading(rohan, "You’re in!")).toHaveCount(0);
  await rohan.clock.runFor(1_000);
  await join(rohan);
  await expect(heading(rohan, "You’re in!")).toBeVisible();
});

test("a change that arrives by itself does not go unnoticed", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const groupId = await groupOf([], { fare: 600 });
  await rohan.goto(groupPath(groupId));
  await expect(button(rohan, "Join this ride")).toBeEnabled();
  await expect(rohan.getByText("This ride has just changed.")).toHaveCount(0);
  // A screen reader only reads it out if its element was there before, and not taken out of the page while it was empty.
  const card = main(rohan).locator("section", { has: button(rohan, "Join this ride") });
  const notice = (await card.getByRole("status", { includeHidden: true }).elementHandle())!;
  expect(await notice.evaluate((element) => getComputedStyle(element).display)).not.toBe("none");
  await changeGroup(id("Meera"), groupId, { fare: 1_200 });
  await rohan.clock.runFor(10_000);
  await expect(rohan.getByRole("status").filter({ hasText: "This ride has just changed. Check the new details." })).toBeVisible();
  expect(await notice.textContent()).toBe("This ride has just changed. Check the new details.");
  await rohan.clock.runFor(1_000);
  await join(rohan);
  await expect(heading(rohan, "You’re in!")).toBeVisible();
});

test("someone who already has a ride reads about a change as well, before they switch", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const [, target] = [await groupOf(["Rohan"]), await createGroup(id("Divya"), { ...tripAt(40 * day), seats: 4, fare: 600 })];
  await rohan.goto(groupPath(target));
  await expect(link(rohan, "Switch to this ride")).toBeVisible();
  await changeGroup(id("Divya"), target, { fare: 3_000 });
  // The link is there before the page has finished loading, so the first try can come too early.
  await expect(async () => {
    await rohan.clock.runFor(10_000);
    await expect(rohan.getByText("This ride has just changed. Check the new details.")).toBeVisible({ timeout: 1_000 });
  }).toPass();
});

test("a change does not go unnoticed because a press before it got lost", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const groupId = await groupOf([], { fare: 600 });
  await rohan.goto(groupPath(groupId));
  await expect(button(rohan, "Join this ride")).toBeEnabled();
  await rohan.route("**/join", (route) => route.abort(), { times: 1 });
  await join(rohan);
  await expect(rohan.getByText(noConnection)).toBeVisible();
  await changeGroup(id("Meera"), groupId, { fare: 1_200 });
  await nextUpdate(rohan, groupPath(groupId));
  await expect(rohan.getByText("This ride has just changed. Check the new details.", { exact: true })).toBeVisible();
  await expect(rohan.getByText(noConnection)).toBeVisible();
});

test("a question that arrives when it is too late for an answer is not shown", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const groupId = await groupOf([], { fare: 600, seats: 2 });
  await rohan.goto(groupPath(groupId));
  await expect(button(rohan, "Join this ride")).toBeEnabled();
  await changeGroup(id("Meera"), groupId, { fare: 1_200 });
  let [hasAnswered, letGo] = [() => {}, () => {}];
  const [answered, isTime] = [new Promise<void>((resolve) => (hasAnswered = resolve)), new Promise<void>((resolve) => (letGo = resolve))];
  await rohan.route("**/join", async (route) => {
    const response = await route.fetch();
    hasAnswered();
    await isTime;
    await route.fulfill({ response });
  });
  await join(rohan);
  await answered;
  await joinGroup(id("Priya"), groupId);
  await nextUpdate(rohan, groupPath(groupId));
  await expect(heading(rohan, "This ride is full")).toBeVisible();
  letGo();
  await rohan.waitForTimeout(500);
  await expect(heading(rohan, "This ride is full")).toBeVisible();
  await expect(rohan.getByText(/then try again\.$/)).toHaveCount(0);
});

test("nobody is asked to try again when it is too late for that", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  const groupId = await groupOf([], { fare: 600, seats: 2 });
  await rohan.goto(groupPath(groupId));
  await expect(button(rohan, "Join this ride")).toBeEnabled();
  await changeGroup(id("Meera"), groupId, { fare: 1_200 });
  await join(rohan);
  await expect(rohan.getByText(/then try again\.$/)).toBeVisible();
  await joinGroup(id("Priya"), groupId);
  await rohan.clock.runFor(10_000);
  await expect(heading(rohan, "This ride is full")).toBeVisible();
  await expect(rohan.getByText(/then try again\.$/)).toHaveCount(0);
});

test("TEST-11: none of these pages opens for someone who is not the organiser", async ({ as }) => {
  const priya = await as("Priya");
  const groupId = await groupOf(["Priya", "Rohan"]);
  for (const path of [cancelPath, removePath, changePath, bookingPath, switchPath]) {
    await priya.goto(path(groupId));
    await expect(priya).toHaveURL(groupPath(groupId));
    await priya.goto(path("no-such-group"));
    await expect(heading(priya, "Page not found")).toBeVisible();
  }
});

test("without a connection, the question about removing someone stays, and can be answered afterwards", async ({ as }) => {
  const meera = await as("Meera");
  const groupId = await groupOf(["Priya"]);
  await meera.goto(removePath(groupId));
  await read(meera);
  await meera.context().setOffline(true);
  await button(meera, "Remove Priya Nair").click();
  await expect(meera.getByText(/^We couldn’t connect\./)).toBeVisible();
  await meera.context().setOffline(false);
  await button(meera, "Remove Priya Nair").click();
  await expect(meera).toHaveURL(groupPath(groupId));
  expect(await gone(groupId)).toBe(1);
});

test("TEST-83: every new page fits at every width, also with long names", async ({ as }) => {
  test.slow();
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  const long = `V${"enkatasubramanian".repeat(3)}`.slice(0, settings.signUp.maxNameLength);
  const place = { ...tripAt(0).place, name: "https://maps.example/".padEnd(settings.text.maxPlaceName, "a") };
  await db.update(users).set({ name: long }).where(eq(users.id, id("Rohan")));
  try {
    const trip = { ...tripAt(40 * day), place };
    const groupId = await createGroup(id("Meera"), { ...trip, seats: 6, fare: 50_000, joining: "approval" });
    const fits = async (page: Page, address: string, title: string | RegExp) => {
      await page.goto(address);
      await expect(heading(page, title).first()).toBeVisible();
      for (const width of [320, 360, 768, 1280]) {
        await page.setViewportSize({ width, height: 700 });
        await test.step(`${title} at ${width} pixels`, () => expectToFit(page));
      }
    };
    await fits(meera, changePath(groupId), "Edit this ride");
    await memberOf(groupId, "Rohan", trip);
    await fits(meera, removePath(groupId), `Remove ${long}?`);
    await memberOf(groupId, "Divya", trip);
    await askToJoin(id("Ananya"), groupId);
    for (const [path, title] of [[removePath, "Remove someone"], [cancelPath, "Cancel this ride?"], [bookingPath, "Update booking status"], [changePath, "Edit this ride"], [groupPath, "Manage your ride"]] as const) {
      await fits(meera, path(groupId), title);
    }
    await setBooking(id("Meera"), groupId, "booked");
    await fits(meera, groupPath(groupId), "Your ride is booked");
    const [ride, target] = [await createGroup(id("Rohan"), { ...tripAt(50 * day), place, seats: 4 }), await createGroup(id("Meera"), { ...tripAt(50 * day), place, seats: 4 })];
    await joinGroup(id("Priya"), ride);
    await fits(priya, groupPath(target), /^Ride to/);
    await fits(priya, switchPath(target), "Switch to this ride?");
    await removeMember(id("Rohan"), ride, id("Priya"));
    await fits(priya, groupPath(ride), "You were removed from this ride");
    await fits(priya, TRIPS_PATH, "My trips");
    await cancelGroup(id("Meera"), groupId, ["Rohan", "Divya"].map(id));
    await fits(meera, NOTIFICATIONS_PATH, "Notifications");
  } finally {
    await db.update(users).set({ name: person("Rohan").name }).where(eq(users.id, id("Rohan")));
  }
});
