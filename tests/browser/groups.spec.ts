import { expect, type Page } from "@playwright/test";
import { findCommonPlaces } from "@/rules/common-places";
import { groupPath, NEW_GROUP_PATH, TRIPS_PATH } from "@/rules/paths";
import { day, formatDay, formatLongDay, fromIndianTime, hour, minute, toIndianTime } from "@/rules/time";
import { withTrip } from "@/rules/trip-address";
import { daysToChoose } from "@/rules/trips";
import { createGroup, joinGroup } from "@/server/groups";
import { test } from "../steps/devices";
import { person } from "../steps/people";
import { dateIn, join, openGroup, openResults, resetGroups, tripAt, tripTomorrow } from "../steps/groups";
import { choosePlace } from "../steps/places";
import { pressAsSoonAs } from "../steps/taps";
import { nextUpdate } from "../steps/updates";
import { signIn } from "../steps/sign-in";

test.beforeEach(resetGroups);

const seats = (page: Page, taken: string) => page.getByRole("img", { name: `${taken} seats taken` });
const main = (page: Page) => page.getByRole("main");
/** The day this many days after today, as the pages write it. */
const dayIn = (days: number, time: string) => formatDay(fromIndianTime(dateIn(days), time), new Date());
const lateCab = groupPath("demo-airport-after-midnight");
const lastSeat = groupPath("demo-airport-last-seat");
const fullCab = groupPath("demo-yesvantpur-full");

test("TEST-20, TEST-24 and TEST-87: a student finds a cab after midnight and joins it, and the others see it", async ({ as }) => {
  const [priya, meera] = [await as("Priya"), await as("Meera")];
  await meera.clock.install();
  await meera.goto(lateCab);
  await expect(seats(meera, "2 of 4")).toBeVisible();
  await expect(main(meera).getByText("Priya Nair")).toBeHidden();

  await openResults(priya);
  const results = priya.getByRole("listitem");
  await expect(results).toHaveCount(3);
  await expect(results.first()).toContainText("12:30 am");
  await expect(results.first()).toContainText("Next day");
  await expect(results.first()).toContainText("Leaves 45 minutes after your time");
  await expect(results.nth(1)).not.toContainText("Next day");
  await expect(results.nth(1)).toContainText("IIIT Bangalore350 m from campus");
  await expect(results.first()).toContainText("Arjun Menon");
  // Two are in already, and with Priya it would be three.
  await expect(results.first()).toContainText("Your share: about ₹467");
  await expect(priya.getByRole("heading", { name: "Other times" })).toBeVisible();
  await expect(priya.getByText("None of these work for you?")).toBeVisible();

  await openGroup(priya, "12:30 am");
  await expect(priya.getByText(formatLongDay(fromIndianTime(dateIn(2), "00:30"), new Date()), { exact: true })).toBeVisible();
  await expect(priya.getByText(/^That’s late on \w+day night\.$/)).toBeVisible();
  await expect(priya.getByText("Estimate: ₹1,400 in total, split between 3, including you.")).toBeVisible();
  await expect(main(priya).getByText("Meera Iyer")).toBeHidden();
  await join(priya);
  await expect(priya.getByRole("heading", { name: "You’re in!" })).toBeVisible();
  await expect(seats(priya, "3 of 4")).toBeVisible();
  for (const name of ["Arjun Menon", "Meera Iyer", "Priya Nair (you)"]) await expect(main(priya).getByText(name)).toBeVisible();

  // Meera's page is still open. After ten seconds it shows the new member by itself.
  await meera.clock.runFor(10_000);
  await expect(main(meera).getByText("Priya Nair")).toBeVisible();
  await expect(seats(meera, "3 of 4")).toBeVisible();

  await priya.getByRole("link", { name: "My trips" }).click();
  await expect(priya.getByRole("listitem").first()).toContainText("12:30 am");
});

test("when the cab fills up, the page stays where it is, and the alternatives come right after that", async ({ as }) => {
  const [rohan, small] = [await as("Rohan"), await as("Ananya")];
  // Next to the small button for sharing, this title needs two lines on a phone, and without it only one.
  const place = findCommonPlaces("yesvantpur")[0]!;
  const id = await createGroup(person("Meera").id, { ...tripAt(40 * day), place, seats: 2 });
  await small.setViewportSize({ width: 360, height: 740 });
  for (const page of [rohan, small]) {
    await page.clock.install();
    await page.goto(groupPath(id));
    await expect(page.getByRole("button", { name: "Join this ride" })).toBeVisible();
  }
  const topOfTrip = async (page: Page) => (await page.locator("section").first().boundingBox())!.y;
  const before = await Promise.all([rohan, small].map(topOfTrip));
  await joinGroup(person("Priya").id, id);
  for (const page of [rohan, small]) {
    await page.clock.runFor(10_000);
    await expect(page.getByRole("heading", { name: "This ride is full" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toHaveCount(0);
  }
  expect(await Promise.all([rohan, small].map(topOfTrip))).toEqual(before);
  // On a computer, the map is next to the alternatives, and not above them.
  const [step, others] = [rohan.getByRole("heading", { name: "This ride is full" }), rohan.getByRole("heading", { name: /^(Still need|Other rides)/ })];
  const distance = (await others.boundingBox())!.y - (await step.boundingBox())!.y;
  expect(distance).toBeLessThan(160);
});

test("TEST-26: two students press Join for the last seat at the same moment, and one of them gets it", async ({ as }) => {
  const pages = [await as("Rohan"), await as("Ananya")];
  for (const page of pages) {
    await page.goto(lastSeat);
    await expect(page.getByText("1 seat left")).toBeVisible();
    // Filling the cab shares the number at once, so nobody should be told that it stays private.
    await expect(page.getByText("Others in this ride will see your name. You’d take the last seat, so they’ll see your phone number right away.")).toBeVisible();
  }
  await Promise.all(pages.map(join));
  const [winner, loser] = (await pages[0]!.getByRole("heading", { name: "Your ride is full" }).or(pages[0]!.getByText("just filled up")).textContent()) === "Your ride is full"
    ? pages
    : [pages[1]!, pages[0]!];

  await expect(winner!.getByRole("heading", { name: "Your ride is full" })).toBeVisible();
  await expect(seats(winner!, "4 of 4")).toBeVisible();
  // First the page as it is now, and then the message, which has to be there still.
  await expect(loser!.getByRole("heading", { name: "This ride is full" })).toBeVisible();
  await expect(loser!.getByText("This ride just filled up.")).toBeVisible();
  await expect(loser!.getByRole("button", { name: "Join this ride" })).toBeHidden();
  // The alternatives come right after that, before anything else about the full group.
  await expect(loser!.getByRole("heading", { name: "Other rides for this trip" })).toBeInViewport();
  await expect(loser!.getByRole("listitem").filter({ hasText: "9:15 pm" })).toContainText(dayIn(2, "21:15"));
  await openGroup(loser!, "9:15 pm");
  await expect(loser!.getByRole("button", { name: "Join this ride" })).toBeVisible();
});

test("a link works while an answer is on its way, and the late answer does not take anyone back", async ({ as }) => {
  const [priya, ananya] = [await as("Priya"), await as("Ananya")];
  await priya.goto(lateCab);
  await ananya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
  for (const { page, button, time } of [
    { page: priya, button: "Join this ride", time: "12:30 am" },
    { page: ananya, button: "Create ride", time: "11:45 pm" },
  ]) {
    let letGo = () => {};
    const isTime = new Promise<void>((resolve) => (letGo = resolve));
    await page.route("**/api/groups**", (route) => isTime.then(() => route.continue()));
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByRole("button", { name: /…$/ })).toBeDisabled();
    await page.getByRole("link", { name: "My trips" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /My trips|No trips yet/ })).toBeVisible();

    const answered = page.waitForResponse("**/api/groups**");
    letGo();
    expect((await answered).ok()).toBe(true);
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(TRIPS_PATH);
    await page.reload();
    await expect(page.getByRole("listitem").first()).toContainText(time);
  }
});

test("a second tap on a result does not join the ride that opens", async ({ as }) => {
  const priya = await as("Priya");
  await openResults(priya);
  await pressAsSoonAs(priya, "Join this ride");
  await priya.getByRole("listitem").first().getByRole("link").click();
  await expect(priya.getByRole("button", { name: "Join this ride" })).toBeVisible();
  await priya.waitForTimeout(600);
  await expect(priya.getByRole("heading", { name: "You’re in!" })).toHaveCount(0);
  await join(priya);
  await expect(priya.getByRole("heading", { name: "You’re in!" })).toBeVisible();
});

test("TEST-23: a student who is in a group for the journey is led to it, and can only switch to another", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.goto(lateCab);
  await join(rohan);
  await expect(rohan.getByRole("heading", { name: "You’re in!" })).toBeVisible();

  await openResults(rohan, { departure: { date: dateIn(1), time: "21:00" } });
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
  await expect(rohan.getByRole("listitem").filter({ hasText: "10:15 pm" })).toBeVisible();
  await expect(rohan.getByRole("link", { name: "Create a ride" })).toBeVisible();

  await openGroup(rohan, "10:15 pm");
  await expect(rohan.getByRole("button", { name: "Join this ride" })).toBeHidden();
  await expect(rohan.getByRole("link", { name: "Switch to this ride" })).toBeVisible();
  await rohan.getByRole("link", { name: "View your ride" }).click();
  await expect(rohan).toHaveURL(lateCab);
});

test("someone who has a ride is led to it from a full group as well, and not sent to look for another", async ({ as }) => {
  const trip = { ...tripAt(0), departsAt: fromIndianTime(dateIn(1), "23:00") };
  const full = await createGroup(person("Ananya").id, { ...trip, seats: 2 });
  await joinGroup(person("Priya").id, full);
  await joinGroup(person("Rohan").id, "demo-airport-after-midnight");

  const rohan = await as("Rohan");
  await rohan.goto(groupPath(full));
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
  await expect(rohan.getByRole("link", { name: /^View your ride to Kempegowda/ })).toHaveAttribute("href", lateCab);
  await expect(rohan.getByRole("link", { name: /^View your ride/ })).toContainText(dayIn(2, "00:30"));
  await expect(rohan.getByText(/Other rides for this trip|Still need a ride/)).toHaveCount(0);
});

test("a group that does not meet on the campus itself says so on its own page, too", async ({ as }) => {
  const priya = await as("Priya");
  // Whoever gets a link never sees the results.
  await priya.goto(groupPath("demo-airport-evening"));
  await expect(priya.getByText("350 m from campus")).toBeInViewport();
});

test("Back after a changed search leads to the earlier results, and they stay", async ({ as }) => {
  const priya = await as("Priya");
  await priya.setViewportSize({ width: 360, height: 740 });
  await priya.clock.install();
  await openResults(priya);
  const [change, find] = [priya.getByText("Change", { exact: true }), priya.getByRole("button", { name: "Find rides" })];
  const update = () => nextUpdate(priya, "/search");
  await change.click();
  // Without a change, the form only folds up again, and the results are in view.
  await find.click();
  await expect(find).toHaveCount(0);
  await expect(priya.getByRole("heading", { name: "3 rides going your way" })).toBeInViewport({ ratio: 1 });

  await change.click();
  await expect(priya.getByText("Close", { exact: true })).toBeVisible();
  await priya.getByLabel("Time").fill("22:00");
  // An update in the middle of it changes nothing that has been entered.
  await update();
  await expect(priya.getByLabel("Time")).toHaveValue("22:00");
  await find.click();
  await expect(priya.getByText(`${dayIn(1, "22:00")}, 10:00 pm`)).toBeVisible();
  await expect(find).toHaveCount(0);
  await priya.goBack();
  await expect(priya.getByText(/, 11:45\spm$/)).toBeVisible();

  // The page has updated itself, and nothing else has changed.
  await update();
  await expect(priya.getByText(/, 11:45\spm$/)).toBeVisible();
  await expect(priya.getByRole("heading", { name: "3 rides going your way" })).toBeVisible();
});

test("TEST-23: when nothing fits, the page says so and offers to start a group with the same trip", async ({ as }) => {
  const priya = await as("Priya");
  await openResults(priya, { departure: { date: dateIn(40), time: "05:30" } });
  await expect(priya.getByRole("heading", { name: "No open rides for this trip yet" })).toBeVisible();
  await priya.getByRole("link", { name: "Create a ride" }).click();
  await expect(priya.getByRole("heading", { name: "Create a ride" })).toBeVisible();
  await expect(main(priya).getByText(`${dayIn(40, "05:30")}, 5:30 am`)).toBeVisible();
  await expect(priya.getByRole("group", { name: "Seats, including yours" }).getByRole("radio")).toHaveCount(5);
  await expect(main(priya).getByText("Kempegowda International Airport")).toBeVisible();

  await priya.getByText("3", { exact: true }).click();
  await priya.getByLabel("Total fare").fill("₹1,500");
  await priya.getByRole("button", { name: "Create ride" }).click();
  await expect(priya.getByRole("heading", { name: "Others can join your ride" })).toBeVisible();
  await expect(seats(priya, "1 of 3")).toBeVisible();
  await expect(priya.getByText("Your share: about ₹1,500")).toBeVisible();

  // Going back twice leads to the results. They know about the new group at once.
  await priya.goBack();
  await expect(priya.getByRole("heading", { name: "Create a ride" })).toBeVisible();
  await priya.goBack();
  await expect(priya.getByText("You already have a ride for this trip.")).toBeVisible();
});

test("TEST-12: what the server sends to an outsider holds no other names and no phone numbers", async ({ as }) => {
  const priya = await as("Priya");
  for (const address of [lateCab, fullCab]) {
    const response = await priya.goto(address);
    const sent = (await response!.text()) + (await priya.content());
    expect(sent).toMatch(/Arjun Menon|Meera Iyer/);
    for (const hidden of ["Farhan Ali", "Nikhil Das", "Sneha Patil", person("Arjun").phone, person("Meera").phone, person("Farhan").phone]) {
      expect(sent).not.toContain(hidden);
    }
  }
});

test("TEST-71: phone numbers appear when the group is full, each with a button that opens the right chat", async ({ as }) => {
  const meera = await as("Meera");
  await meera.goto(lateCab);
  await expect(meera.getByText("You can call or message each other here an hour before departure, or earlier if the ride fills up or booking starts.")).toBeVisible();
  await expect(meera.getByRole("link", { name: /^Chat/ })).toHaveCount(0);

  await meera.goto(fullCab);
  await expect(meera.getByText(person("Farhan").phone)).toBeVisible();
  const [chat] = await Promise.all([
    meera.waitForEvent("popup"),
    meera.getByRole("link", { name: "Chat with Farhan Ali on WhatsApp" }).click(),
  ]);
  expect(chat.url()).toBe("https://wa.me/910000000011");
});

test("TEST-72 and TEST-73: a shared link leads to the group, and shows nothing before signing in", async ({ as, baseURL }) => {
  const meera = await as("Meera");
  await meera.goto(lateCab);
  const [whatsApp] = await Promise.all([meera.waitForEvent("popup"), meera.getByRole("link", { name: "Share on WhatsApp" }).click()]);
  const text = new URL(whatsApp.url()).searchParams.get("text")!;
  expect(text).toContain("Sharing a ride from IIIT Bangalore to Kempegowda International Airport");
  expect(text).toMatch(/12:30\sam \(late on \w+day night\) · 2 seats left/);
  const link = text.match(/https?:\S+$/)![0];
  expect(link).toBe(baseURL + lateCab);

  const someone = await as();
  const response = await someone.goto(link);
  await expect(someone.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect((await response!.text()) + (await someone.content())).not.toMatch(/Kempegowda|Arjun|12:30/);
  await signIn(someone, person("Karthik"));
  await expect(someone.getByRole("heading", { name: "Ride to Kempegowda International Airport" })).toBeVisible();
});

test("TEST-95: a link to a group that is full or finished says so, and offers a search for the same trip", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(lastSeat);
  await join(priya);
  const rohan = await as("Rohan");
  await expect(priya.getByRole("heading", { name: "Your ride is full" })).toBeVisible();
  await expect(priya.getByText("Vikram Singh manages the booking. Get in touch, and agree on where to meet.", { exact: true })).toBeVisible();

  await rohan.goto(lastSeat);
  await expect(rohan.getByRole("heading", { name: "This ride is full" })).toBeVisible();
  await expect(rohan.getByText("About ₹375 each")).toBeVisible();
  await rohan.getByRole("link", { name: "Search for this trip" }).click();
  await expect(rohan.getByText("IIIT Bangalore → Kempegowda International Airport")).toBeVisible();

  const ananya = await as("Ananya");
  await ananya.goto(groupPath("demo-last-week"));
  await expect(ananya.getByRole("heading", { name: "This ride has left" })).toBeVisible();
  await ananya.getByRole("link", { name: "Search for this trip" }).click();
  // The message is in view, although the form with its map is longer than the screen.
  await expect(ananya.getByText("That time has already passed. Choose a later one.")).toBeInViewport({ ratio: 1 });
  await expect(ananya.getByLabel("Date")).toBeFocused();
});

test("TEST-77: My trips shows upcoming groups, soonest first, then the past one, also after signing in again", async ({ as }) => {
  const rohan = await as();
  await rohan.goto("/sign-in?next=/trips");
  await signIn(rohan, person("Rohan"));
  await expect(rohan.getByText("Nothing planned right now.")).toBeVisible();
  for (const address of [lastSeat, lateCab]) {
    await rohan.goto(address);
    await join(rohan);
    await expect(rohan.getByRole("heading", { name: /^(You’re in!|Your ride is full)$/ })).toBeVisible();
  }

  const again = await as();
  await again.goto("/sign-in?next=/trips");
  await signIn(again, person("Rohan"));
  const trips = again.getByRole("listitem");
  await expect(trips).toHaveCount(3);
  await expect(trips.nth(0)).toContainText("12:30 am");
  await expect(trips.nth(0)).toContainText(/Late on \w+day night/);
  await expect(trips.nth(1)).toContainText("10:30 pm");
  await expect(trips.nth(1)).toContainText("Full");
  await expect(trips.nth(1)).toContainText("Your share: about ₹375");
  await expect(trips.nth(1)).toContainText(dayIn(2, "22:30"));
  await expect(again.getByText("Leaving soon")).toHaveCount(0);
  await expect(trips.nth(2)).toContainText("5:30 am");
});

test("TEST-89: a search that is not filled in correctly gets a message next to each field, and keeps the input", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto("/search");
  // The form does not offer days that cannot be chosen.
  await expect(priya.getByLabel("Date")).toHaveAttribute("min", dateIn(0));
  await expect(priya.getByLabel("Date")).toHaveAttribute("max", daysToChoose(new Date()).last);
  const search = () => priya.getByRole("button", { name: "Find rides" }).click();
  const wrong = priya.locator("p.text-danger");

  await search();
  await expect(wrong).toHaveText(["Choose a place from the list, or set the pin on the map.", "Choose a time."]);
  // The first wrong field has the focus, and only the wrong ones are marked, together with their message.
  await expect(priya.getByLabel("Where to?")).toBeFocused();
  await expect(priya.getByLabel("Where to?")).toHaveAccessibleDescription(/Choose a place from the list/);
  await expect(priya.getByLabel("Time")).toHaveAttribute("aria-invalid", "true");
  await expect(priya.getByLabel("Time")).toHaveAccessibleDescription("Choose a time.");
  await expect(priya.getByLabel("Date")).not.toHaveAttribute("aria-invalid");

  // Typed text alone is not a place. A past day can still be typed.
  await priya.getByLabel("Where to?").fill("Airport road");
  await priya.getByLabel("Date").fill(dateIn(-1));
  await priya.getByLabel("Time").fill("10:00");
  await search();
  await expect(wrong).toHaveText([
    "Choose a place from the list, or set the pin on the map.",
    "That time has already passed. Choose a later one.",
  ]);
  await expect(priya.getByLabel("Where to?")).toHaveValue("Airport road");

  await priya.getByLabel("Where to?").fill("airport");
  await priya.getByRole("option", { name: "Kempegowda International Airport" }).click();
  // A message goes away as soon as its field has changed.
  await expect(wrong).toHaveText(["That time has already passed. Choose a later one."]);
  await priya.getByLabel("Date").fill(dateIn(400));
  await expect(wrong).toHaveCount(0);
  await search();
  await expect(wrong).toHaveText(["Choose a date within the next 6 months."]);
  await priya.getByLabel("Date").fill(dateIn(1));
  await priya.getByLabel("Time").fill("23:45");
  await search();
  await expect(priya.getByRole("heading", { name: "3 rides going your way" })).toBeVisible();

  // Back leads to the form as it was filled in.
  await priya.goBack();
  await expect(priya.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  await expect(priya.getByLabel("Where to?")).toHaveValue("Kempegowda International Airport");
  await expect(priya.getByLabel("Date")).toHaveValue(dateIn(1));
  await expect(priya.getByLabel("Time")).toHaveValue("23:45");
});

test("what someone changes in the search after pressing Back stays, also when an update would be due", async ({ as }) => {
  const priya = await as("Priya");
  await priya.clock.install();
  await priya.goto("/search");
  await choosePlace(priya, "airport", "Kempegowda International Airport");
  await priya.getByLabel("Date").fill(dateIn(1));
  await priya.getByLabel("Time").fill("23:45");
  await priya.getByRole("button", { name: "Find rides" }).click();
  await expect(priya.getByRole("heading", { name: "3 rides going your way" })).toBeVisible();
  await priya.goBack();
  await expect(priya.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  await priya.getByLabel("Time").fill("22:00");
  await priya.clock.runFor(10_000);
  await priya.waitForTimeout(1_000);
  await expect(priya.getByLabel("Time")).toHaveValue("22:00");
  await expect(priya.getByLabel("Where to?")).toHaveValue("Kempegowda International Airport");
});

test("results stay when the time of the search comes, and a later cab can still be joined", async ({ as }) => {
  const priya = await as("Priya");
  const place = { name: "Mysuru Palace", latitude: 12.3052, longitude: 76.6552 };
  const justNow = toIndianTime(new Date(Date.now() - 2 * minute));
  await openResults(priya, { place, departure: justNow });
  await expect(priya.getByRole("heading", { name: "No open rides for this trip" })).toBeVisible();
  await expect(priya.getByText("That time has already passed.")).toBeVisible();
  await expect(priya.getByRole("link", { name: "Choose a later time" })).toBeVisible();

  await createGroup(person("Meera").id, { ...tripAt(3 * hour), place, seats: 4 });
  await priya.reload();
  await expect(priya.getByRole("heading", { name: "1 ride going your way" })).toBeVisible();
  await expect(priya.getByText("Nothing within 3 hours of your time yet.")).toBeVisible();
  await expect(priya.getByText(/None of these work for you|Need another time/)).toHaveCount(0);

  // When there cannot be any more, the form says what is wrong.
  await openResults(priya, { place, departure: toIndianTime(new Date(Date.now() - 9 * hour)) });
  await expect(priya.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  await expect(priya.getByText("That time has already passed. Choose a later one.")).toBeInViewport({ ratio: 1 });
});

test("with a single ride in the results, nobody reads about several", async ({ as }) => {
  const priya = await as("Priya");
  await openResults(priya, { direction: "to_campus", departure: { date: dateIn(4), time: "15:00" } });
  await expect(priya.getByRole("heading", { name: "1 ride going your way" })).toBeVisible();
  await expect(priya.getByText("Need another time?")).toBeVisible();
  await expect(priya.getByText("None of these work for you?")).toHaveCount(0);
});

test("whoever already has a ride close to their time does not read that there is none", async ({ as }) => {
  await joinGroup(person("Priya").id, "demo-airport-early-evening");
  const priya = await as("Priya");
  await openResults(priya, { departure: { date: dateIn(1), time: "16:00" } });
  await expect(priya.getByText("You already have a ride for this trip.")).toBeVisible();
  await expect(priya.getByText("No other rides within 3 hours of your time yet.", { exact: true })).toBeVisible();
});

test("a search for a trip within the next hour explains why no group can be started", async ({ as }) => {
  const priya = await as("Priya");
  const place = { name: "Mysuru Palace", latitude: 12.3052, longitude: 76.6552 };
  await openResults(priya, { place, departure: toIndianTime(new Date(Date.now() + 40 * minute)) });
  await expect(priya.getByText("You leave in less than an hour, which is too soon for others to join.")).toBeVisible();
  await expect(priya.getByRole("link", { name: "Create a ride" })).toBeHidden();
  await priya.getByRole("link", { name: "Choose a later time" }).click();
  await expect(priya.getByLabel("Where to?")).toHaveValue(place.name);
});

test("an organiser whom nobody has joined is told so when the group closes", async ({ as }) => {
  const id = await createGroup(person("Meera").id, { ...tripAt(50 * minute), seats: 4, fare: 1200 });
  const [meera, priya] = [await as("Meera"), await as("Priya")];
  await meera.goto(groupPath(id));
  await expect(meera.getByRole("heading", { name: "Nobody else is in your ride" })).toBeVisible();
  await expect(meera.getByText("1 of 4 seats taken")).toBeVisible();
  await expect(meera.getByText(/Get in touch|Nobody else is in this ride yet|seats left|call or message|gets cheaper/)).toHaveCount(0);
  await expect(meera.getByText("Estimate: ₹1,200 in total.")).toBeVisible();
  // Nor does anyone else read that they could make it cheaper.
  await priya.goto(groupPath(id));
  await expect(priya.getByText("About ₹1,200", { exact: true })).toBeVisible();
  await expect(priya.getByText(/gets cheaper|each/)).toHaveCount(0);
});

test("TEST-90: a wrong clock on the device changes nothing", async ({ as }) => {
  const priya = await as("Priya");
  await priya.clock.setFixedTime(new Date(Date.now() + 300 * day));
  await openResults(priya);
  await expect(priya.getByRole("listitem").first()).toContainText("Next day");
  await priya.getByText("Change", { exact: true }).click();
  await priya.getByLabel("Time").fill("22:00");
  await priya.getByRole("button", { name: "Find rides" }).click();
  await expect(priya.getByRole("listitem").first()).toContainText("10:15 pm");
});

test("TEST-14, TEST-82 and TEST-90: a new group that the server refuses gets a message next to the field, and keeps the input", async ({ as }) => {
  const priya = await as("Priya");
  // Far enough away when the form is opened, and too close when it arrives at the server.
  await priya.route("**/api/groups", async (route) => {
    const body = route.request().postDataJSON();
    await route.continue({ postData: { ...body, departure: { ...body.departure, date: dateIn(0), time: "00:01" } } });
  });
  await openResults(priya, { departure: { date: dateIn(40), time: "05:30" } });
  await priya.getByRole("link", { name: "Create a ride" }).click();
  await priya.getByLabel("Total fare").fill("1500");
  await priya.getByRole("button", { name: "Create ride" }).click();
  await expect(priya.getByText("That time has already passed. Choose a later one.")).toBeVisible();
  await expect(priya.getByLabel("Total fare")).toHaveValue("1500");

  // The form itself refuses what it can already see.
  await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow({ departure: toIndianTime(new Date(Date.now() + hour / 2)) })));
  // The fare from before comes back first. Someone who types in the same moment would add to it.
  await expect(priya.getByLabel("Total fare")).toHaveValue("1500");
  await priya.getByLabel("Total fare").fill("a lot");
  await priya.getByRole("button", { name: "Create ride" }).click();
  await expect(priya.getByText("That’s too soon for others to join. Choose a time more than an hour from now.")).toBeVisible();
  await expect(priya.getByText("Enter a whole amount from ₹1 to ₹50,000, or leave it empty.")).toBeVisible();
  await expect(priya.getByLabel("Total fare")).toHaveValue("a lot");

  // Changing the trip leads through the search again, so that nobody misses a group that exists already.
  // The link is at the top of the page, and once more next to the message.
  await priya.getByRole("alert").getByRole("link", { name: "Change the trip" }).click();
  await expect(priya.getByLabel("Where to?")).toHaveValue("Kempegowda International Airport");
  await priya.getByLabel("Date").fill(dateIn(1));
  await priya.getByLabel("Time").fill("23:45");
  await priya.getByRole("button", { name: "Find rides" }).click();
  await expect(priya.getByRole("heading", { name: "3 rides going your way" })).toBeVisible();
});

test("REQ-16: without a fare, no fare is shown", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(groupPath("demo-back-to-campus"));
  await expect(priya.getByRole("button", { name: "Join this ride" })).toBeVisible();
  await expect(main(priya).getByText("₹")).toHaveCount(0);
  await expect(main(priya).getByText(/share:|Estimate/)).toHaveCount(0);
});

test("someone who already has a ride is not told that there is none, and can still start another group", async ({ as }) => {
  const meera = await as("Meera");
  await openResults(meera, { place: findCommonPlaces("yesvantpur")[0]!, departure: { date: dateIn(1), time: "07:30" } });
  await expect(meera.getByText("You already have a ride for this trip.")).toBeVisible();
  // It is the heading of this page, for those who go from heading to heading.
  await expect(meera.getByRole("heading", { level: 1, name: "No other rides are going your way right now." })).toBeVisible();
  await expect(meera.getByText("No open rides for this trip yet")).toBeHidden();
  await expect(meera.getByRole("link", { name: "Create a ride" })).toBeVisible();
});
