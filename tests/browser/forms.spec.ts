import { expect, type Page } from "@playwright/test";
import { noConnection } from "@/messages";
import { findCommonPlaces } from "@/rules/common-places";
import { NEW_GROUP_PATH, SEARCH_PATH } from "@/rules/paths";
import { distanceKm } from "@/rules/places";
import { editPath, readTrip, withTrip } from "@/rules/trip-address";
import { askToJoin } from "@/server/groups";
import { test } from "../steps/devices";
import { dateIn, resetGroups, tripTomorrow } from "../steps/groups";
import { lookAtNotifications } from "../steps/notifications";
import { person } from "../steps/people";
import { choosePlace, clickMap, placeField } from "../steps/places";
import { signIn, signOut } from "../steps/sign-in";

/*
 * What someone enters in a form is still there when they come back to it in the same tab (REQ-21), and
 * nobody else sees it.
 */

test.beforeEach(resetGroups);

const toStation = findCommonPlaces("ksr")[0]!;

test("a look at the notifications does not empty a form that is half filled in", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
  const [threeSeats, decides, fare] = [
    priya.getByRole("radio", { name: "3" }),
    priya.getByRole("radio", { name: /^People I accept/ }),
    priya.getByLabel(/^Cab fare/),
  ];
  // The circles themselves are hidden, so people press their labels.
  await priya.locator("label").filter({ has: threeSeats }).click();
  await priya.locator("label").filter({ has: decides }).click();
  await fare.fill("1,200");
  await lookAtNotifications(priya);
  await expect(fare).toHaveValue("1,200");
  await expect(threeSeats).toBeChecked();
  await expect(decides).toBeChecked();

  // The search, on the way through the navigation.
  const link = (name: string) => priya.getByRole("link", { name, exact: true }).first();
  await link("Find a ride").click();
  await choosePlace(priya, "airport", "Kempegowda International Airport");
  await priya.getByLabel("Date").fill(dateIn(1));
  await priya.getByLabel("Time").fill("23:45");
  await link("My trips").click();
  await expect(priya.getByRole("heading", { name: "My trips" })).toBeVisible();
  await link("Find a ride").click();
  await expect(priya.getByLabel("Time")).toHaveValue("23:45");
  await expect(placeField(priya)).toHaveValue("Kempegowda International Airport");
  // Once it has been used, the next search starts afresh.
  await priya.getByRole("button", { name: "Find groups" }).click();
  await expect(priya.getByRole("heading", { name: /going your way$/ })).toBeVisible();
  await link("Find a ride").click();
  await expect(priya.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  await expect(placeField(priya)).toHaveValue("");
});

test("after a look at the notifications, a time that has been corrected has no complaint next to it", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(editPath(tripTomorrow({ departure: { date: dateIn(0), time: "00:00" } })));
  const complaint = priya.getByText("That time has already passed. Choose a later one.");
  await expect(complaint).toBeVisible();
  await priya.getByLabel("Date").fill(dateIn(1));
  await priya.getByLabel("Time").fill("23:45");
  await expect(complaint).toHaveCount(0);
  await lookAtNotifications(priya);
  await expect(priya.getByLabel("Time")).toHaveValue("23:45");
  await expect(complaint).toHaveCount(0);
  await expect(priya.locator("[aria-invalid=true]")).toHaveCount(0);
});

test("a pin that was set by hand stays while someone gives it a name, also after a look at the notifications", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(SEARCH_PATH);
  await expect(priya.getByRole("button", { name: "Find groups" })).toBeEnabled();
  await placeField(priya).click();
  await priya.getByRole("option", { name: /Set the pin/ }).click();
  await clickMap(priya, "Your place", 40, 20);
  const hint = priya.getByText("Now give this place a name.");
  await expect(hint).toBeVisible();
  await lookAtNotifications(priya);
  await expect(hint).toBeVisible();
  await placeField(priya).pressSequentially("My");
  await lookAtNotifications(priya);
  await expect(placeField(priya)).toHaveValue("My");
  await placeField(priya).press("End");
  await placeField(priya).pressSequentially(" gate");
  await priya.getByLabel("Date").fill(dateIn(1));
  await priya.getByLabel("Time").fill("23:45");
  await priya.getByRole("button", { name: "Find groups" }).click();
  await expect(priya.getByText("IIIT Bangalore → My gate")).toBeVisible();

  // Whoever corrects the name after the search has to set the pin again, but does not have to look for the spot.
  const spot = () => readTrip(Object.fromEntries(new URL(priya.url()).searchParams)).place!;
  const before = spot();
  await priya.goBack();
  await placeField(priya).press("End");
  await placeField(priya).pressSequentially(" two");
  await priya.getByRole("option", { name: /Set the pin/ }).click();
  await clickMap(priya, "My gate two", 0, 0);
  await priya.getByRole("button", { name: "Find groups" }).click();
  await expect(priya.getByText("IIIT Bangalore → My gate two")).toBeVisible();
  expect(distanceKm(spot(), before)).toBeLessThan(0.5);
});

test("the beginning of a place is still there after a look at the notifications", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(SEARCH_PATH);
  await placeField(priya).click();
  await placeField(priya).pressSequentially("yesv");
  await lookAtNotifications(priya);
  await expect(placeField(priya)).toHaveValue("yesv");
  await placeField(priya).click();
  await priya.getByRole("option", { name: "Yesvantpur Junction" }).click();
  await lookAtNotifications(priya);
  await expect(placeField(priya)).toHaveValue("Yesvantpur Junction");
  await priya.getByRole("button", { name: "Clear" }).click();
  await lookAtNotifications(priya);
  await expect(placeField(priya)).toHaveValue("");
});

test("whoever signs in after someone else does not see what they were planning", async ({ as }) => {
  const page = await as();
  const remembered = () => page.evaluate(() => sessionStorage.length);
  const [time, fare, newGroup] = [page.getByLabel("Time"), page.getByLabel(/^Cab fare/), withTrip(NEW_GROUP_PATH, tripTomorrow())];
  await page.goto("/sign-in");
  await signIn(page, person("Rohan"));
  await time.fill("23:45");
  await expect.poll(remembered).toBe(1);
  await page.goto(newGroup);
  await fare.fill("1,200");
  await expect.poll(remembered).toBe(2);

  // Rohan’s session is over, but he has not signed out, and now Priya signs in.
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await signIn(page, person("Priya"));
  await expect(page.getByRole("button", { name: "Find groups" })).toBeEnabled();
  await expect(time).toHaveValue("");
  await page.goto(newGroup);
  await expect(page.getByRole("button", { name: "Start group" })).toBeEnabled();
  await expect(fare).toHaveValue("");
});

test("signing out counts for all tabs, so the next person finds nothing in them", async ({ as }) => {
  const [first, remembered] = [await as(), () => first.evaluate(() => sessionStorage.length)];
  await first.goto("/sign-in");
  await signIn(first, person("Rohan"));
  await first.getByLabel("Time").fill("04:30");
  await expect.poll(remembered).toBe(1);

  const second = await first.context().newPage();
  await second.goto("/profile");
  await signOut(second);
  await first.waitForURL("/");
  await expect(first.getByRole("heading", { level: 1, name: "Someone on campus is going your way." })).toBeVisible();
  expect(await remembered()).toBe(0);

  await second.goto("/sign-in");
  await signIn(second, person("Priya"));
  await expect(second.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  // Not even with Back, although a browser likes to fill in again what was there before.
  await first.goBack();
  await expect(first.getByRole("button", { name: "Find groups" })).toBeEnabled();
  await expect(first.getByLabel("Time")).toHaveValue("");
});

test("with the keyboard, trying again after a failure only takes another Enter", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
  await priya.route("**/api/**", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  for (const [name, message] of [["Start group", noConnection], ["Sign out", "We couldn’t sign you out."]] as const) {
    const button = priya.getByRole("button", { name });
    await expect(button).toBeEnabled();
    await button.press("Enter");
    await expect(priya.getByText(message)).toBeVisible();
    await expect(button).toBeEnabled();
    await expect(button, name).toBeFocused();
  }

  const nobody = await as();
  await nobody.goto("/sign-in");
  await nobody.getByLabel("Email").fill(person("Priya").email);
  await nobody.getByLabel("Password").fill("not-the-right-password");
  const signInButton = nobody.getByRole("button", { name: "Sign in" });
  await signInButton.press("Enter");
  await expect(nobody.getByRole("alert").filter({ hasText: /\w/ }).first()).toBeVisible();
  await expect(signInButton).toBeFocused();
});

test("while an answer is on its way, nothing is sent a second time", async ({ as }) => {
  const [priya, nobody] = [await as("Priya"), await as()];
  await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
  await nobody.goto("/sign-in");
  await nobody.getByLabel("Email").fill(person("Priya").email);
  await nobody.getByLabel("Password").fill("not-the-right-password");
  for (const [page, address, name, field] of [
    [priya, "/api/groups", /^Start/, /^Cab fare/],
    [nobody, "/api/auth/sign-in/email", /^Sign/, "Password"],
    [priya, "/api/auth/sign-out", "Sign out", undefined],
  ] as const) {
    let sent = 0;
    // The answer never comes, so the button stays busy.
    await page.route(`**${address}`, () => void sent++);
    const button = page.getByRole("button", { name });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toBeDisabled();
    await button.click({ force: true });
    if (field) await page.getByLabel(field).press("Enter");
    await page.waitForTimeout(300);
    expect(sent, address).toBe(1);
  }
});

test.describe("the form for a new group", () => {
  const start = (page: Page) => page.getByRole("button", { name: "Start group" });
  const fare = (page: Page) => page.getByLabel(/^Cab fare/);

  test("explains both ways to join, each with its own words", async ({ as }) => {
    const priya = await as("Priya");
    await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
    await expect(priya.getByRole("radio", { name: "Anyone They get a seat right away." })).toBeChecked();
    await expect(priya.getByRole("radio", { name: "People I accept You get each request, and decide." })).not.toBeChecked();
  });

  test("does not lose the choice of who decides, when it was made before the page had finished loading", async ({ as }) => {
    const priya = await as("Priya");
    const address = withTrip(NEW_GROUP_PATH, tripTomorrow());
    // What she entered at first is not the latest any more when the code arrives.
    await priya.goto(address);
    await fare(priya).fill("1200");

    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await priya.route("**/_next/static/**/*.js*", (route) => released.then(() => route.continue()));
    await priya.goto(address, { waitUntil: "commit" });
    await priya.getByText("People I accept").click();
    await fare(priya).fill("1500");
    await expect(start(priya)).toBeDisabled();
    release();
    await expect(start(priya)).toBeEnabled();
    // Neither is it lost after a look at another page.
    await lookAtNotifications(priya);
    await expect(fare(priya)).toHaveValue("1500");
    // Nobody can change this afterwards (REQ-5).
    const sent = priya.waitForRequest("**/api/groups");
    await start(priya).click();
    expect((await sent).postDataJSON()).toMatchObject({ joining: "approval", fare: 1500 });
  });

  test("starts the group only once when someone agrees to give up a request", async ({ as }) => {
    await askToJoin(person("Rohan").id, "demo-station-early");
    const rohan = await as("Rohan");
    await rohan.goto(withTrip(NEW_GROUP_PATH, tripTomorrow({ place: toStation, departure: { date: dateIn(2), time: "18:00" } })));
    await start(rohan).click();
    const agree = rohan.getByRole("button", { name: "Start my group anyway" });
    await expect(agree).toBeVisible();
    let letGo = () => {};
    const isTime = new Promise<void>((resolve) => (letGo = resolve));
    await rohan.route("**/api/groups", (route) => isTime.then(() => route.continue()));
    await rohan.waitForTimeout(500);
    await agree.click();
    await expect(rohan.getByRole("button", { name: "Starting your group…" })).toBeDisabled();
    await expect(agree).toHaveCount(0);
    letGo();
    await expect(rohan.getByRole("heading", { name: "Your group is ready" })).toBeVisible();
  });

  test("keeps the choices when only the trip is changed, and forgets them once the group has been started", async ({ as }) => {
    const priya = await as("Priya");
    const [sixSeats, decides] = [priya.getByRole("radio", { name: "6" }), priya.getByRole("radio", { name: /^People I accept/ })];
    await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
    await expect(start(priya)).toBeEnabled();
    for (const choice of [sixSeats, decides]) await priya.locator("label").filter({ has: choice }).click();
    await fare(priya).fill("1,200");

    // Another time, on the way that the form offers.
    await priya.getByRole("link", { name: "Change the trip" }).click();
    await priya.getByLabel("Date").fill(dateIn(40));
    await priya.getByRole("button", { name: "Find groups" }).click();
    await priya.getByRole("link", { name: "Start a group" }).click();
    await expect(start(priya)).toBeEnabled();
    await expect(fare(priya)).toHaveValue("1,200");
    for (const choice of [sixSeats, decides]) await expect(choice).toBeChecked();

    // To another place, the fare is another one, too.
    await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow({ place: toStation })));
    await expect(sixSeats).toBeChecked();
    await expect(decides).toBeChecked();
    await expect(fare(priya)).toHaveValue("");

    await start(priya).click();
    await expect(priya.getByRole("heading", { name: "Your group is ready" })).toBeVisible();
    await priya.goto(withTrip(NEW_GROUP_PATH, tripTomorrow({ departure: { date: dateIn(40), time: "05:30" } })));
    await expect(start(priya)).toBeEnabled();
    await expect(sixSeats).not.toBeChecked();
    await expect(decides).not.toBeChecked();
  });

  test("shows a question in full on a small phone, and a second tap does not agree to it", async ({ as }) => {
    await askToJoin(person("Rohan").id, "demo-station-early");
    const rohan = await as("Rohan");
    await rohan.setViewportSize({ width: 320, height: 640 });
    await rohan.goto(withTrip(NEW_GROUP_PATH, tripTomorrow({ place: toStation, departure: { date: dateIn(2), time: "18:00" } })));
    await expect(start(rohan)).toBeEnabled();
    // The second tap of someone impatient comes at the very moment when the new button appears.
    await rohan.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
      new MutationObserver((_, observer) => {
        const agree = [...document.querySelectorAll("button")].find((button) => button.textContent === "Start my group anyway");
        if (!agree) return;
        observer.disconnect();
        agree.click();
      }).observe(document.body, { childList: true, subtree: true });
    });
    await start(rohan).click();
    const [question, agree] = [rohan.getByText(/^You’re still waiting to hear from 1 group/), rohan.getByRole("button", { name: "Start my group anyway" })];
    await expect(question).toBeInViewport({ ratio: 1 });
    await expect(agree).toBeInViewport({ ratio: 1 });
    const [button, navigation] = [(await agree.boundingBox())!, (await rohan.getByRole("navigation").boundingBox())!];
    expect(button.y + button.height).toBeLessThanOrEqual(navigation.y);

    await rohan.waitForTimeout(500);
    await expect(question).toBeVisible();
    await agree.click();
    await expect(rohan.getByRole("heading", { name: "Your group is ready" })).toBeVisible();
  });
});
