import { expect, test, type Page } from "@playwright/test";
import { noConnection } from "@/messages";
import { findCommonPlaces } from "@/rules/common-places";
import { groupPath, NEW_GROUP_PATH, SEARCH_PATH } from "@/rules/paths";
import { distanceKm } from "@/rules/places";
import { day, hour, minute, toIndianTime } from "@/rules/time";
import { withTrip } from "@/rules/trip-address";
import { createGroup, joinGroup } from "@/server/groups";
import { cancelGroup } from "@/server/managing";
import { memberOf, openResults, resetGroups, tripAt, tripTomorrow } from "../steps/groups";
import { person, savedSession } from "../steps/people";
import { nextUpdate } from "../steps/updates";
import {
  answerSearches,
  chosenPlace,
  choosePlace,
  clickMap,
  dragPin,
  holdForms,
  pinOf,
  placeField,
  showEmptyMap,
} from "../steps/places";

/*
 * Small things that people would notice at once, and that no other test looks at. A reviewer found these
 * gaps by making mistakes in the code on purpose. Each test here fails with one of those mistakes.
 */

test.use({ storageState: savedSession("Priya") });
test.beforeEach(async ({ page }) => {
  await resetGroups();
  await showEmptyMap(page);
  await answerSearches(page, () => []);
});

const airport = findCommonPlaces("airport")[0]!;
const lateCab = groupPath("demo-airport-after-midnight");
const newGroup = withTrip(NEW_GROUP_PATH, tripTomorrow());

/** The search form, ready to be used. */
async function openForm(page: Page) {
  await page.goto(SEARCH_PATH);
  await expect(page.getByRole("button", { name: "Find rides" })).toBeEnabled();
}

test("the map of a group shows its pickup point, and not the other end of the trip", async ({ page }) => {
  const sent = await (await page.goto(groupPath("demo-airport-evening")))!.text();
  expect(sent).toContain(String.raw`\"pin\":{\"latitude\":12.8447,\"longitude\":77.6602}`);
});

test("the form for a new group asks where to meet, or where the cab stops", async ({ page }) => {
  for (const [direction, label] of [
    ["from_campus", "Where do you meet?"],
    ["to_campus", "Where does the ride end?"],
  ] as const) {
    await page.goto(withTrip(NEW_GROUP_PATH, tripTomorrow({ direction })));
    await expect(page.getByRole("group", { name: label })).toBeVisible();
  }
});

test("the fields stand in the order of the trip", async ({ page }) => {
  await openForm(page);
  await page.getByText("To campus").click();
  const [from, to] = [await placeField(page).boundingBox(), await page.getByRole("group", { name: "To", exact: true }).boundingBox()];
  expect(from!.y).toBeLessThan(to!.y);
});

test("a group that closed with free seats: its members are told to go, and others are too late", async ({ page }) => {
  const trip = tripAt(50 * minute);
  const id = await createGroup(person("Meera").id, { ...trip, seats: 4 });
  await page.goto(groupPath(id));
  await expect(page.getByRole("heading", { name: "Too late to join" })).toBeVisible();
  await memberOf(id, "Priya", trip);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Leaving soon" })).toBeVisible();
});

test("a wrong clock on the device does not keep anyone from starting a group", async ({ page }) => {
  await page.clock.setFixedTime(new Date(Date.now() + 300 * day));
  await page.goto(newGroup);
  await page.getByRole("button", { name: "Create ride" }).click();
  await expect(page.getByRole("heading", { name: "Others can join your ride" })).toBeVisible();
});

test("an answer that does not come from the app gets a message, and the form keeps the input", async ({ page }) => {
  await page.route("**/api/groups", (route) => route.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad gateway</h1>" }));
  await page.goto(newGroup);
  await page.getByLabel("Total fare").fill("1500");
  await page.getByRole("button", { name: "Create ride" }).click();
  await expect(page.getByText("Something went wrong on our side. Please try again in a minute.")).toBeVisible();
  await expect(page.getByLabel("Total fare")).toHaveValue("1500");
});

test("a result says how far its place is from where the student is going", async ({ page }) => {
  await openResults(page, { place: { ...airport, latitude: airport.latitude + 0.009 } });
  await expect(page.getByRole("listitem").first()).toContainText("1 km from where you’re going");
});

test("below the results, Create a ride leads to the form, but not for a trip within the next hour", async ({ page }) => {
  await openResults(page);
  await page.getByRole("link", { name: "Create a ride" }).click();
  await expect(page.getByRole("heading", { name: "Create a ride" })).toBeVisible();
  // From there, Change leads back to the search with the same trip.
  await page.getByRole("link", { name: "Change the trip" }).click();
  await expect(placeField(page)).toHaveValue(airport.name);

  const place = { name: "Mysuru Palace", latitude: 12.3052, longitude: 76.6552 };
  await createGroup(person("Meera").id, { ...tripAt(2 * hour), place, seats: 4 });
  await openResults(page, { place, departure: toIndianTime(new Date(Date.now() + 40 * minute)) });
  await expect(page.getByRole("heading", { name: "1 ride going your way" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a ride" })).toHaveCount(0);
});

test("a screen reader says what has just happened to a ride: joining it, and its end", async ({ page }) => {
  await page.clock.install();
  await page.goto(lateCab);
  await expect(page.getByRole("button", { name: "Join this ride" })).toBeEnabled();
  // It only reads out what changes in an element that was there before. When the page opens, there is no news yet.
  const announcement = (await page.getByRole("main").getByRole("status").first().elementHandle())!;
  expect(await announcement.textContent()).toBe("");
  await page.getByRole("button", { name: "Join this ride" }).click();
  await expect.poll(() => announcement.textContent()).toBe("You’re in! When someone else joins, you’ll see it here and in your notifications.");
  await cancelGroup(person("Arjun").id, "demo-airport-after-midnight", [person("Meera").id, person("Priya").id]);
  await nextUpdate(page, lateCab);
  await expect(page.getByRole("heading", { name: "This ride was cancelled" })).toBeVisible();
  expect(await announcement.evaluate((element) => element.isConnected && element.textContent)).toBe("This ride was cancelled.");
  // Whoever reads the page from the top after that does not come across it a second time.
  await page.clock.runFor(5_000);
  await expect.poll(() => announcement.textContent()).toBe("");
});

test("the reason why joining failed is still there after the page has updated itself", async ({ page }) => {
  await page.goto(groupPath("demo-airport-last-seat"));
  const button = page.getByRole("button", { name: "Join this ride" });
  await expect(button).toBeEnabled();
  await joinGroup(person("Rohan").id, "demo-airport-last-seat");
  await button.click();
  await expect(page.getByRole("heading", { name: "This ride is full" })).toBeVisible();
  await expect(page.getByText("This ride just filled up.")).toBeVisible();
});

test("the list of places closes when someone goes on to another field, and does not open by itself", async ({ page }) => {
  await openForm(page);
  const list = page.getByRole("listbox");
  await placeField(page).click();
  await expect(list).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(list).toBeHidden();
  // It would cover the message that a place is missing.
  await page.getByRole("button", { name: "Find rides" }).click();
  await expect(placeField(page)).toBeFocused();
  await expect(list).toBeHidden();
});

test("the place field says what is going on after two letters, for a common word, and without a connection", async ({ page }) => {
  await openForm(page);
  await placeField(page).click();
  await placeField(page).pressSequentially("xy");
  await expect(page.getByText("Keep typing…").first()).toBeVisible();
  // Every common place that fits is in the list, and below them the pin.
  await placeField(page).fill("bengaluru");
  await expect(page.getByRole("option")).toHaveCount(findCommonPlaces("bengaluru").length + 1);
  await page.route("**/api/places?*", (route) => route.abort());
  await placeField(page).fill("lalbagh");
  await expect(page.getByText(noConnection).first()).toBeVisible();
});

test("a place that has been chosen is not searched for again", async ({ page }) => {
  await answerSearches(page, () => [{ name: "Mysuru Junction", address: "JLB Road, Mysuru", latitude: 12.3163, longitude: 76.6455 }]);
  await openForm(page);
  const asked: string[] = [];
  page.on("request", (request) => request.url().includes("/api/places") && asked.push(request.url()));
  await choosePlace(page, "mysuru j", "Mysuru Junction");
  await page.waitForTimeout(600);
  expect(asked).toHaveLength(1);
});

test("nothing covers the explanation behind the info button", async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openForm(page);
  const button = page.getByRole("button", { name: "About the spot on campus" });
  await (isMobile ? button.tap() : button.hover());
  const text = page.getByRole("tooltip");
  await expect(text).toBeVisible();
  // From its first line to its last one, the text itself is on top.
  const onTop = await text.evaluate((tip) => {
    const { left, top, width, height } = tip.getBoundingClientRect();
    return [0.05, 0.5, 0.95].every((share) => document.elementFromPoint(left + width / 4, top + height * share) === tip);
  });
  expect(onTop).toBe(true);
});

test("after setting the pin on the map of the whole city, the map shows it from close up", async ({ page }) => {
  await holdForms(page);
  await openForm(page);
  await page.getByLabel("Time").fill("23:45");
  await placeField(page).click();
  await placeField(page).pressSequentially("lalbagh gate");
  await page.getByRole("option", { name: /Set the pin/ }).click();
  await clickMap(page, "lalbagh gate");
  await expect(pinOf(page, "lalbagh gate")).toBeVisible();
  // The map takes a moment to get there.
  await page.waitForTimeout(800);
  const before = (await chosenPlace(page))!;
  await dragPin(page, "lalbagh gate", 100, 0);
  expect(distanceKm((await chosenPlace(page))!, before)).toBeLessThan(1);
});

test("the arrow keys move the pin, and neither the map nor the page", async ({ page }) => {
  await openForm(page);
  await choosePlace(page, "airport", airport.name);
  const pin = pinOf(page, airport.name);
  await pin.focus();
  const { x, y } = (await pin.boundingBox())!;
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(600);
  const now = (await pin.boundingBox())!;
  // The pin is drawn at a whole pixel, so it can be one off if the map has an odd width.
  for (const moved of [now.x - x, now.y - y]) expect(Math.abs(moved - 10)).toBeLessThanOrEqual(1);
});

test("a part of the map that does not arrive only leaves a gap", async ({ page }) => {
  const source = { type: "raster", tileSize: 256, tiles: ["https://tiles.openfreemap.org/tile/{z}/{x}/{y}.png"] };
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.request().url().includes("/styles/")
      ? route.fulfill({ json: { version: 8, sources: { tiles: source }, layers: [{ id: "tiles", type: "raster", source: "tiles" }] } })
      : route.abort(),
  );
  const missing = page.waitForEvent("requestfailed", (request) => request.url().includes("/tile/"));
  await page.goto(lateCab);
  await missing;
  await page.waitForTimeout(500);
  await expect(page.getByText("The map didn’t load.")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Pin", exact: true })).toBeVisible();
});

test("a map names where its data comes from, as the licence asks", async ({ page }) => {
  const source = { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "© OpenStreetMap" };
  const layers = [{ id: "a", type: "circle", source: "a" }];
  await page.route("https://tiles.openfreemap.org/**", (route) => route.fulfill({ json: { version: 8, sources: { a: source }, layers } }));
  await page.goto(lateCab);
  await expect(page.getByText("© OpenStreetMap")).toBeVisible();
});
