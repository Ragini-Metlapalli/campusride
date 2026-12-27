import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { findCommonPlaces } from "@/rules/common-places";
import { NEW_GROUP_PATH } from "@/rules/paths";
import type { Suggestion } from "@/rules/place-search";
import { byCampus, distanceKm, isOnCampus, type Point } from "@/rules/places";
import { editPath, withTrip } from "@/rules/trip-address";
import { db } from "@/server/db";
import { groups } from "@/server/db/schema";
import { settings } from "@/settings";
import { dateIn, resetGroups, tripTomorrow } from "../steps/groups";
import { savedSession } from "../steps/people";
import {
  answerSearches,
  answerSpots,
  campusPoint,
  chosenPlace,
  choosePlace,
  clickMap,
  dragPin,
  mapOf,
  pinOf,
  placeField,
  pushPin,
  holdForms,
  showEmptyMap,
} from "../steps/places";

const airport = "Kempegowda International Airport";
const mysuru: Suggestion = { name: "Mysuru Junction", address: "JLB Road, Mysuru", latitude: 12.3163, longitude: 76.6455 };

test.use({ storageState: savedSession("Priya") });

/** Everything the page asks for that is not a part of the page itself. */
let asked: string[];
test.beforeEach(async ({ page }) => {
  asked = [];
  page.on("request", (request) => /openfreemap|api\/places/.test(request.url()) && asked.push(request.url()));
  await showEmptyMap(page);
  await answerSearches(page, () => []);
  await holdForms(page);
  await page.goto("/search");
  // Everything except the place.
  await page.getByLabel("Date").fill(dateIn(1));
  await page.getByLabel("Time").fill("23:45");
  // The list opens as soon as the page reacts.
  await placeField(page).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await placeField(page).press("Escape");
});

/** Where a point ends up after moving it by some pixels on a map that shows an entrance. */
function shifted({ latitude, longitude }: Point, right: number, down: number): Point {
  const degreesPerPixel = 360 / (512 * 2 ** 15.5);
  return {
    latitude: latitude - down * degreesPerPixel * Math.cos((latitude * Math.PI) / 180),
    longitude: longitude + right * degreesPerPixel,
  };
}

/** The pin is where it should be if it is less than three pixels, or five metres, away. */
async function expectPlace(page: Page, name: string, position: Point) {
  await expect.poll(async () => (await chosenPlace(page))?.name).toBe(name);
  await expect.poll(async () => distanceKm((await chosenPlace(page))!, position)).toBeLessThan(0.005);
}

test("a common place appears at once, and what else the search finds is added below it", async ({ page }) => {
  await placeField(page).click();
  await expect(page.getByRole("option")).toHaveCount(6);
  expect(asked).toEqual([]);

  let sendAnswer = () => {};
  const answer = new Promise<void>((resolve) => (sendAnswer = resolve));
  const area = { name: "Whitefield", address: "Bengaluru, Karnataka", latitude: 12.9696, longitude: 77.7497 };
  const sameStation = { name: "Whitefield", address: "Kadugodi", latitude: 12.9966, longitude: 77.7612 };
  await answerSearches(page, async () => (await answer, [sameStation, area]));
  await placeField(page).pressSequentially("whitefield");
  await expect(page.getByRole("option")).toHaveText([/Whitefield Railway Station/, /Set the pin/]);
  sendAnswer();
  await expect(page.getByRole("option")).toHaveText([/Whitefield Railway Station/, /Whitefield.*Bengaluru, Karnataka/, /Set the pin/]);
  await expect(page.getByText("Powered by Geoapify")).toBeVisible();

  await page.getByRole("option", { name: "Whitefield Bengaluru, Karnataka" }).click();
  expect(await chosenPlace(page)).toEqual({ name: area.name, latitude: area.latitude, longitude: area.longitude });
});

test("the map loads only when it is needed", async ({ page }) => {
  expect(asked.filter((url) => url.includes("openfreemap"))).toEqual([]);
  await choosePlace(page, "airport", airport);
  await expect(pinOf(page, airport)).toBeVisible();
  await expect(page.getByRole("listbox")).toBeHidden();
  expect(asked.some((url) => url.includes("openfreemap"))).toBe(true);
});

/** The code of the pages arrives late, as on a slow phone. Returns what lets it through. */
async function holdCode(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

test("what was entered before the page had finished loading is not lost", async ({ page }) => {
  const release = await holdCode(page);
  await page.reload({ waitUntil: "commit" });
  await page.getByText("To campus").click();
  await page.getByLabel("Date").fill(dateIn(2));
  await page.getByLabel("Time").fill("06:15");
  await placeField(page).click();
  await placeField(page).pressSequentially("airport");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(page.getByRole("button", { name: "Find rides" })).toBeDisabled();

  release();
  await expect(page.getByRole("option", { name: airport })).toBeVisible();
  await expect(placeField(page)).toHaveValue("airport");
  await expect(page.getByLabel("Where from?")).toBeVisible();
  await expect(page.getByLabel("Date")).toHaveValue(dateIn(2));
  await expect(page.getByLabel("Time")).toHaveValue("06:15");

  // Neither is it lost when they look at another page and come back.
  await page.getByRole("link", { name: "My trips" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /trips/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Time")).toHaveValue("06:15");
  await expect(page.getByLabel("Date")).toHaveValue(dateIn(2));
  await expect(page.getByLabel("Where from?")).toBeVisible();
});

test("a place that was typed over another one before the page had finished loading is not lost either", async ({ page }) => {
  // This time, the page with the trip in its address has to arrive.
  await page.unrouteAll();
  await showEmptyMap(page);
  await answerSearches(page, () => []);
  const release = await holdCode(page);
  await page.goto(editPath(tripTomorrow()), { waitUntil: "commit" });
  await expect(placeField(page)).toHaveValue(airport);
  await placeField(page).fill("yesvantpur");
  await page.getByLabel("Time").fill("07:30");
  release();
  await expect(page.getByRole("button", { name: "Find rides" })).toBeEnabled();
  await expect(placeField(page)).toHaveValue("yesvantpur");
  await expect(page.getByLabel("Time")).toHaveValue("07:30");
  await placeField(page).click();
  await page.getByRole("option", { name: "Yesvantpur Junction" }).click();
  await holdForms(page);
  await expectPlace(page, "Yesvantpur Junction", findCommonPlaces("yesvantpur")[0]!);
});

test("the same goes for a new group, which nobody could correct afterwards", async ({ page }) => {
  const release = await holdCode(page);
  await page.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()), { waitUntil: "commit" });
  // Not just any 3, because the bell can show one as well.
  await page.getByRole("group", { name: "Seats, including yours" }).getByText("3", { exact: true }).click();
  await page.getByLabel("Total fare").fill("1500");
  // Until then, the button waits, because pressing it would reload the page.
  await expect(page.getByRole("button", { name: "Create ride" })).toBeDisabled();
  release();

  const sent = page.waitForRequest("**/api/groups");
  await page.getByRole("button", { name: "Create ride" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ seats: 3, fare: 1500 });
});

test("TEST-13: the place is where the pin was dropped, and keeps its name", async ({ page }) => {
  await answerSearches(page, () => [mysuru]);
  await choosePlace(page, "mysuru j", mysuru.name);
  await expectPlace(page, mysuru.name, mysuru);

  // Not over the zoom buttons, which are close on the small map of a phone. A mouse would lose the pin there.
  await dragPin(page, mysuru.name, -120, -60);
  await expectPlace(page, mysuru.name, shifted(mysuru, -120, -60));
  await dragPin(page, mysuru.name, 200, 90);
  await expectPlace(page, mysuru.name, shifted(mysuru, 80, 30));

  // A click on the pin itself changes nothing. A click on the map brings the pin there.
  await pinOf(page, mysuru.name).click();
  await expectPlace(page, mysuru.name, shifted(mysuru, 80, 30));
  await clickMap(page, mysuru.name, 40, 50);
  await expectPlace(page, mysuru.name, shifted(mysuru, 40, 50));
});

test("TEST-13: a new group is saved where the pin was dropped, and still is after loading the page again", async ({ page }) => {
  await resetGroups();
  await answerSearches(page, () => [mysuru]);
  await page.getByText("To campus").click();
  await choosePlace(page, "mysuru j", mysuru.name);
  await expect(pinOf(page, mysuru.name)).toBeVisible();
  await dragPin(page, mysuru.name, -120, -60);

  await page.unrouteAll();
  await showEmptyMap(page);
  await page.getByRole("button", { name: "Find rides" }).click();
  await page.getByRole("link", { name: "Create a ride" }).click();
  await page.getByRole("button", { name: "Create ride" }).click();
  await expect(page.getByRole("heading", { name: "Others can join your ride" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: `Map with the pickup point at ${mysuru.name}` }).getByRole("img", { name: "Pin" })).toBeVisible();

  const [saved] = await db.select().from(groups).where(eq(groups.placeName, mysuru.name));
  const position = { latitude: saved!.placeLatitude, longitude: saved!.placeLongitude };
  expect(distanceKm(position, shifted(mysuru, -120, -60))).toBeLessThan(0.005);
});

/** What the service says about a spot at the airport, and about one in the city. */
const terminal = { landmark: "Terminal 2", road: "KIAL T2 Entry Road", address: "KIAL T2 Entry Road, Anneshvara" };
const cityRoad = { landmark: "State Bank of India", road: "100 Feet Road", address: "100 Feet Road, Indiranagar" };
const hint = (page: Page, text: string) => page.getByText(text, { exact: true });

test("TEST-112: the name in the field follows the pin, and comes back with it", async ({ page }) => {
  await answerSpots(page, () => terminal);
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  await expect(hint(page, "Drag the pin to the exact spot.")).toBeVisible();
  const mapBelowField = async (name: string) => (await mapOf(page, name).boundingBox())!.y - (await placeField(page).boundingBox())!.y;
  const before = await mapBelowField(airport);

  await pushPin(page, `Terminal 2, ${airport}`, "ArrowRight", 4);
  await expect(hint(page, "You’ve moved the pin by 350 m.")).toBeVisible();
  await expectPlace(page, `Terminal 2, ${airport}`, shifted(start, 200, 0));
  // Nothing moves under the finger while the texts change.
  expect(await mapBelowField(`Terminal 2, ${airport}`)).toBe(before);

  await pushPin(page, airport, "ArrowLeft", 4);
  await expect(hint(page, "Drag the pin to the exact spot.")).toBeVisible();
  await expectPlace(page, airport, start);
});

test("TEST-112: far away from its place, the pin brings the name of the road there", async ({ page }) => {
  await answerSpots(page, () => cityRoad);
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  asked.length = 0;
  await pushPin(page, "100 Feet Road, Indiranagar", "ArrowLeft", 14);
  await expect(hint(page, "You’ve moved the pin by 1.1 km.")).toBeVisible();
  // One question for all of these steps, because every question counts as a search.
  expect(asked.filter((url) => url.includes("/spot?"))).toHaveLength(1);
  // Screen readers do not notice a new text in a field, so they get it here.
  await expect(page.getByRole("status").filter({ hasText: "100 Feet Road, Indiranagar" })).toBeAttached();
  const { name, ...position } = (await chosenPlace(page))!;
  expect(name).toBe("100 Feet Road, Indiranagar");
  expect(distanceKm(position, start)).toBeGreaterThan(1);

  // The field is still for searching.
  await placeField(page).fill("ksr");
  await expect(page.getByRole("option", { name: "KSR Bengaluru Railway Station" })).toBeVisible();
});

test("TEST-112: a click far away on the map of the whole city does the same", async ({ page }) => {
  await answerSpots(page, () => cityRoad);
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  for (let count = 0; count < 6; count++) {
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.waitForTimeout(400);
  }
  await clickMap(page, airport, -120, -40);
  await expect(placeField(page)).toHaveValue("100 Feet Road, Indiranagar");
  expect(distanceKm((await chosenPlace(page))!, start)).toBeGreaterThan(5);
});

test("TEST-112: the name fits at once, also if nobody knows what is there, and a name of their own stays", async ({ page }) => {
  await choosePlace(page, "airport", airport);
  await pushPin(page, `1.1 km from ${airport}`, "ArrowLeft", 14);
  await expect(hint(page, "You’ve moved the pin by 1.1 km.")).toBeVisible();
  expect((await chosenPlace(page))!.name).toBe(`1.1 km from ${airport}`);

  await placeField(page).fill("Dhaba on the highway");
  await page.getByRole("option", { name: /Set the pin/ }).click();
  await clickMap(page, "Dhaba on the highway");
  await answerSpots(page, () => cityRoad);
  await pushPin(page, "Dhaba on the highway", "ArrowUp", 2);
  expect((await chosenPlace(page))!.name).toBe("Dhaba on the highway");
});

test("the name can arrive while someone is moving the pin again, and the pin stays under the finger", async ({ page }) => {
  await answerSpots(page, async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return terminal;
  });
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.waitForTimeout(500);
  await dragPin(page, airport, -50, 0);

  const middle = async () => {
    const box = (await page.getByRole("application", { name: /^Pin/ }).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const { x, y } = await middle();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y - 30, { steps: 5 });
  await expect(placeField(page)).toHaveValue(`Terminal 2, ${airport}`);
  const held = await middle();
  expect(Math.abs(held.x - (x + 40)) + Math.abs(held.y - (y - 30))).toBeLessThan(2);
  await page.mouse.move(x + 50, y, { steps: 5 });
  await page.mouse.up();
  // On this map, a pixel is twice as wide. In the end, the pin is back where it was.
  await expect.poll(async () => distanceKm((await chosenPlace(page))!, start)).toBeLessThan(0.01);
});

test("a press on the button before the name is there sends what can be seen, and nothing changes afterwards", async ({ page }) => {
  let release = () => {};
  await answerSpots(page, async () => {
    await new Promise<void>((resolve) => (release = resolve));
    return cityRoad;
  });
  await choosePlace(page, "airport", airport);
  await pinOf(page, airport).focus();
  for (let steps = 0; steps < 14; steps++) await page.keyboard.press("Shift+ArrowLeft");
  // Something else is missing as well, so the form stays, with a message.
  await page.getByLabel("Time").fill("");
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Find rides" }).click();
  const message = page.locator("[aria-invalid=true]");
  await expect(message).toHaveCount(1);
  const before = await page.locator("form").innerText();
  release();
  await page.waitForTimeout(600);
  expect(await page.locator("form").innerText()).toBe(before);
  await expect(placeField(page)).toHaveValue(`1.1 km from ${airport}`);
});

test("whoever goes on with the form while the name is on its way loses nothing, and nothing is sent by itself", async ({ page }) => {
  await answerSpots(page, async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return cityRoad;
  });
  // With the pin set by hand, the text is the name, so what they type counts and not what is found.
  await placeField(page).click();
  await page.getByRole("option", { name: /Set the pin/ }).click();
  await clickMap(page, "Your place");
  await placeField(page).pressSequentially("My gate", { delay: 120 });
  await page.waitForTimeout(600);
  await expect(placeField(page)).toHaveValue("My gate");
  expect((await chosenPlace(page))!.name).toBe("My gate");
});

test("a pin that is set by hand for the airport cannot be anywhere else under this name", async ({ page }) => {
  await answerSpots(page, () => cityRoad);
  await placeField(page).fill(airport);
  await page.getByRole("option", { name: /Set the pin/ }).click();
  await clickMap(page, airport);
  await expect(placeField(page)).toHaveValue("100 Feet Road, Indiranagar");
  expect((await chosenPlace(page))!.name).toBe("100 Feet Road, Indiranagar");
});

test("a link without a name for its place asks once what is there", async ({ page }) => {
  await page.unrouteAll();
  await showEmptyMap(page);
  // Two links, because the form remembers what was entered for an address.
  for (const [at, spot, text] of [["12.97,77.64", null, ""], ["12.98,77.65", cityRoad, "100 Feet Road, Indiranagar"]] as const) {
    await answerSpots(page, () => spot);
    asked.length = 0;
    await page.goto(`/search?direction=from_campus&place=%20&at=${at}&date=${dateIn(1)}&time=18:00&change=1`);
    await expect(placeField(page)).toHaveValue(text);
    if (!spot) await expect(hint(page, "Now give this place a name.")).toBeVisible();
    await page.waitForTimeout(1_500);
    expect(asked.filter((url) => url.includes("/spot?"))).toHaveLength(1);
  }
});

test("near its place, the pin keeps the name if the server does not answer", async ({ page }) => {
  await page.route("**/api/places/spot?*", (route) => route.abort());
  await choosePlace(page, "airport", airport);
  await pushPin(page, airport, "ArrowRight", 5);
  await expect(hint(page, "You’ve moved the pin by 400 m.")).toBeVisible();
  expect((await chosenPlace(page))!.name).toBe(airport);
});

test("only the last spot counts, and nothing overwrites what someone types in the meantime", async ({ page }) => {
  let count = 0;
  await answerSpots(page, async () => {
    const isFirst = ++count === 1;
    // The answer about the first spot comes last.
    if (isFirst) await new Promise((resolve) => setTimeout(resolve, 1_200));
    return isFirst ? { address: "Too late" } : cityRoad;
  });
  const push = async () => {
    const question = page.waitForRequest("**/api/places/spot?*");
    await page.getByRole("application", { name: /^Pin/ }).focus();
    await page.keyboard.press("Shift+ArrowLeft");
    await question;
  };
  await choosePlace(page, "airport", airport);
  await pinOf(page, airport).focus();
  for (let steps = 0; steps < 14; steps++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(placeField(page)).toHaveValue(`1.1 km from ${airport}`);
  await expect.poll(() => count).toBe(1);
  await push();
  await expect(placeField(page)).toHaveValue("100 Feet Road, Indiranagar");
  await page.waitForTimeout(1_200);
  await expect(placeField(page)).toHaveValue("100 Feet Road, Indiranagar");

  await push();
  await placeField(page).fill("yesv");
  await page.waitForTimeout(600);
  await expect(placeField(page)).toHaveValue("yesv");
  await expect(page.getByRole("option", { name: "Yesvantpur Junction" })).toBeVisible();
});

test("a pin that is released next to the map stays where it was dropped, and does not stick to the mouse", async ({ page }) => {
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  const [pin, map] = [(await pinOf(page, airport).boundingBox())!, (await mapOf(page, airport).boundingBox())!];
  const [x, y] = [pin.x + pin.width / 2, pin.y + pin.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Out of the map on the right, at the height where the pin already was.
  await page.mouse.move(map.x + map.width - 10, y, { steps: 10 });
  await page.mouse.move(map.x + map.width + 60, y, { steps: 5 });
  await page.mouse.up();
  const dropped = (await chosenPlace(page))!;
  expect(distanceKm(dropped, start)).toBeGreaterThan(0.2);

  await page.mouse.move(map.x + map.width / 2, y - 80, { steps: 5 });
  expect(await chosenPlace(page)).toEqual(dropped);

  // A right click opens a menu, and does not take the pin along.
  const box = (await pinOf(page, airport).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(box.x - 80, box.y, { steps: 5 });
  expect(await pinOf(page, airport).boundingBox()).toEqual(box);
  await page.mouse.up({ button: "right" });
});

test("the pin moves with the arrow keys", async ({ page }) => {
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  await pinOf(page, airport).focus();
  for (const key of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowUp"]) await page.keyboard.press(key);
  await expectPlace(page, airport, shifted(start, 30, -10));
  await page.keyboard.press("Shift+ArrowDown");
  await expectPlace(page, airport, shifted(start, 30, 40));

  // Far beyond the edge of the map, the map follows.
  for (let count = 0; count < 12; count++) await page.keyboard.press("Shift+ArrowLeft");
  await expectPlace(page, airport, shifted(start, -570, 40));
  await expect(pinOf(page, airport)).toBeInViewport();
  await expect(pinOf(page, airport)).toBeFocused();
});

test("TEST-15: when the search is down, the student sets the pin by hand and names the place", async ({ page }) => {
  const message = "Search isn’t working right now, but you can still set the pin on the map.";
  await page.route("**/api/places?*", (route) => route.fulfill({ status: 503, json: { message } }));
  await placeField(page).pressSequentially("lalbagh west gate");
  await expect(page.getByRole("status").filter({ hasText: message })).toBeAttached();
  await expect(page.getByRole("option")).toHaveText([/Set the pin on the map.*“lalbagh west gate”/]);

  await page.getByRole("option").click();
  await expect(page.getByText("Pick a spot on the map that’s easy to find")).toBeVisible();
  // Nothing is chosen until the student has set the pin.
  await expect(pinOf(page, "lalbagh west gate")).toBeHidden();
  expect(await chosenPlace(page)).toBeNull();

  await clickMap(page, "lalbagh west gate");
  await expect(pinOf(page, "lalbagh west gate")).toBeVisible();
  const bengaluru = { latitude: 12.9716, longitude: 77.5946 };
  await expect.poll(async () => distanceKm((await chosenPlace(page))!, bengaluru)).toBeLessThan(0.2);

  // The text is now only the name, so it can change without losing the pin.
  const before = (await chosenPlace(page))!;
  await placeField(page).fill("Lalbagh, west gate");
  await expect(page.getByRole("listbox")).toBeHidden();
  expect(await chosenPlace(page)).toEqual({ ...before, name: "Lalbagh, west gate" });

  // Clearing the field leads back to the search.
  await page.getByRole("button", { name: "Clear" }).click();
  expect(await chosenPlace(page)).toBeNull();
  await expect(placeField(page)).toBeFocused();
  await expect(page.getByRole("option", { name: airport })).toBeVisible();
});

test("a pin can be set by hand with the keyboard alone, and named afterwards", async ({ page }) => {
  await placeField(page).focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  const map = mapOf(page, "Your place").getByRole("region");
  await expect(map).toHaveAccessibleName("Map. Press Enter to set the pin in the middle.");
  await map.focus();
  await page.keyboard.press("Enter");
  await expect(pinOf(page, "Your place")).toBeFocused();
  await expect(page.getByText("Now give this place a name.")).toBeVisible();
  await placeField(page).fill("Cubbon Park");
  expect((await chosenPlace(page))?.name).toBe("Cubbon Park");
});

test("after another place, setting the pin by hand continues in the same region", async ({ page }) => {
  await answerSearches(page, () => []);
  await choosePlace(page, "airport", airport);
  const start = (await chosenPlace(page))!;
  // The map has to know the first place before it can continue there.
  await expect(pinOf(page, airport)).toBeVisible();
  await placeField(page).fill("Taxi stand, terminal two");
  await page.getByRole("option", { name: "Set the pin on the map" }).click();
  await expect(pinOf(page, "Taxi stand, terminal two")).toBeHidden();

  // 40 pixels are several kilometres now, and not only one street.
  await clickMap(page, "Taxi stand, terminal two", 40);
  await expect.poll(async () => distanceKm((await chosenPlace(page))!, start)).toBeGreaterThan(2);
  expect(distanceKm((await chosenPlace(page))!, start)).toBeLessThan(5);
  await expect(pinOf(page, "Taxi stand, terminal two")).toBeInViewport();
});

test("Enter during a search does not lead away from the places that are about to appear", async ({ page }) => {
  await answerSearches(page, () => [mysuru]);
  await placeField(page).pressSequentially("mysuru j");
  await placeField(page).press("Enter");
  await expect(page.getByRole("option", { name: mysuru.name })).toBeVisible();
  // As always, the first Enter only leads to the first entry.
  await placeField(page).press("Enter");
  await placeField(page).press("Enter");
  expect((await chosenPlace(page))?.name).toBe(mysuru.name);
});

test("a place right by campus is not offered, and the list says why", async ({ page }) => {
  await page.route("**/api/places?*", (route) => route.fulfill({ json: { places: [], message: byCampus } }));
  await placeField(page).pressSequentially("electronic city");
  await expect(page.getByText("That’s right by campus. Choose a place more than 2 km away.").first()).toBeVisible();
  await expect(page.getByText("We couldn’t find that.")).toHaveCount(0);
});

test("changing the text after choosing makes the choice invalid", async ({ page }) => {
  await answerSearches(page, () => []);
  await choosePlace(page, "airport", airport);
  await placeField(page).press("End");
  await placeField(page).pressSequentially(" hotel");
  expect(await chosenPlace(page)).toBeNull();
  await expect(mapOf(page, `${airport} hotel`)).toBeHidden();
  await expect(page.getByText("We couldn’t find that. Try another name, or set the pin on the map.").first()).toBeVisible();

  await placeField(page).clear();
  await choosePlace(page, "yesv", "Yesvantpur Junction");
  await expect(pinOf(page, "Yesvantpur Junction")).toBeInViewport();
});

test("the server is asked once after a pause in typing, and an answer that comes too late is ignored", async ({ page }) => {
  let sendFirstAnswer = () => {};
  const firstAnswer = new Promise<void>((resolve) => (sendFirstAnswer = resolve));
  await answerSearches(page, async (text) => {
    if (text === "mysuru j") await firstAnswer;
    return [{ ...mysuru, name: `Answer to ${text}` }];
  });

  await placeField(page).pressSequentially("mysuru j");
  await expect.poll(() => asked).toHaveLength(1);
  await expect(page.getByText("Searching…").first()).toBeVisible();
  await placeField(page).pressSequentially("unction");
  await expect(page.getByRole("option").first()).toHaveText(/Answer to mysuru junction/);
  expect(asked).toHaveLength(2);

  sendFirstAnswer();
  await page.waitForTimeout(300);
  await expect(page.getByRole("option").first()).toHaveText(/Answer to mysuru junction/);
});

test("the list works with the keyboard, and says what is highlighted", async ({ page }) => {
  const field = page.getByRole("combobox", { name: "Where to?" });
  const isHighlighted = async (name: string) => {
    const option = page.getByRole("option", { name, selected: true });
    await expect(option).toHaveCount(1);
    await expect(field).toHaveAttribute("aria-activedescendant", (await option.getAttribute("id"))!);
  };
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await field.pressSequentially("majestic");
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("listbox", { name: "Suggestions" })).toHaveAttribute("id", (await field.getAttribute("aria-controls"))!);
  await expect(field).not.toHaveAttribute("aria-activedescendant");

  // Text alone is not enough, so the first Enter only leads to the first entry.
  await field.press("Enter");
  await isHighlighted("KSR Bengaluru Railway Station");
  expect(await chosenPlace(page)).toBeNull();
  await field.press("ArrowDown");
  await isHighlighted("Kempegowda Bus Station");
  await field.press("ArrowDown");
  await isHighlighted("Set the pin on the map");
  await field.press("ArrowDown");
  await isHighlighted("KSR Bengaluru Railway Station");
  await field.press("ArrowUp");
  await isHighlighted("Set the pin on the map");

  await field.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(field).toHaveValue("majestic");
  await field.press("ArrowDown");
  await field.press("ArrowDown");
  await field.press("ArrowDown");
  await isHighlighted("Kempegowda Bus Station");
  await field.press("Enter");
  await expect(field).toHaveValue("Kempegowda Bus Station");
  await expect(field).toHaveAttribute("aria-expanded", "false");
  expect((await chosenPlace(page))?.name).toBe("Kempegowda Bus Station");
});

test("in a search, the campus is simply there, and an info button explains the rest", async ({ page, isMobile }) => {
  const campus = page.getByRole("group", { name: "From" });
  await expect(campus.getByText("IIIT Bangalore")).toBeVisible();
  await expect(campus.getByRole("button")).toHaveCount(1);

  const [button, text] = [campus.getByRole("button", { name: "About the spot on campus" }), campus.getByRole("tooltip")];
  await expect(button).toHaveAccessibleDescription(/up to 2 km away/);
  await expect(text).toBeHidden();
  // A phone has no mouse. There, a tap opens it, see "a tap opens the explanation" below.
  if (!isMobile) {
    await button.hover();
    await expect(text).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(text).toBeHidden();
  }

  // With the keyboard, it opens when the button is reached, and Escape closes it.
  await page.getByRole("radio", { name: "From campus" }).focus();
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await expect(text).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeHidden();

  // The other way round, the campus is where the trip ends.
  await page.getByText("To campus").click();
  await expect(page.getByRole("group", { name: "To", exact: true }).getByText("IIIT Bangalore")).toBeVisible();
});

test("whoever starts a group can move the spot on campus, but not out of the campus area", async ({ page }) => {
  await page.goto(withTrip(NEW_GROUP_PATH, tripTomorrow()));
  await page.getByRole("button", { name: "Change" }).click();
  await expect(pinOf(page, "IIIT Bangalore")).toBeVisible();
  await dragPin(page, "IIIT Bangalore", 30, 20);
  const near = await campusPoint(page);
  expect(distanceKm(near, settings.campus)).toBeGreaterThan(0.2);
  expect(isOnCampus(near)).toBe(true);

  for (const [right, down] of [[210, 0], [-460, 60], [250, 60]] as const) {
    await dragPin(page, "IIIT Bangalore", right, down);
    const point = await campusPoint(page);
    expect(isOnCampus(point), JSON.stringify(point)).toBe(true);
    expect(distanceKm(point, settings.campus)).toBeCloseTo(settings.campus.areaKm, 2);
  }

  // The pin is still there after closing and opening the map again.
  const last = await campusPoint(page);
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Change" }).click();
  await expect(pinOf(page, "IIIT Bangalore")).toBeVisible();
  expect(await campusPoint(page)).toEqual(last);
});

test("when the map cannot load, the page says so, and the place can still be chosen", async ({ page }) => {
  await page.unroute("https://tiles.openfreemap.org/**");
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await choosePlace(page, "airport", airport);
  await expect(page.getByText("The map didn’t load. Check your connection and try again.")).toBeVisible();
  expect((await chosenPlace(page))?.name).toBe(airport);

  await page.unroute("https://tiles.openfreemap.org/**");
  await showEmptyMap(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(pinOf(page, airport)).toBeVisible();
  await dragPin(page, airport, 40, 0);
  await expect.poll(async () => (await chosenPlace(page))?.longitude).toBeGreaterThan(77.711);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 600 }, isMobile: true, hasTouch: true });

  test("a tap opens the explanation, and a tap elsewhere closes it, also on a very small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    const [text, button] = [page.getByRole("tooltip"), page.getByRole("button", { name: "About the spot on campus" })];
    // Like Safari, which does not give the focus to a button that is tapped.
    await button.evaluate((element) => element.addEventListener("mousedown", (event) => event.preventDefault()));
    await button.tap();
    await expect(text).toBeVisible();
    const box = (await text.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    await page.getByRole("heading", { level: 1 }).tap();
    await expect(text).toBeHidden();
  });

  /** Moves one finger over the screen. Only Chromium can imitate that, so these tests are left out in other browsers. */
  async function swipe(page: Page, x: number, y: number, right: number, down: number) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let step = 1; step <= 10; step++) {
      const touchPoints = [{ x: x + (right * step) / 10, y: y + (down * step) / 10 }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  test("the first tap on the button counts, also while the list of places is open", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await placeField(page).tap();
    await placeField(page).pressSequentially("mall of asia");
    await expect(page.getByRole("listbox")).toBeVisible();
    // The hint keeps its room below the list, and a screen reader still knows it.
    await expect(page.getByText("A spot that’s easy to find, not your home address.")).toBeVisible();
    await page.getByRole("button", { name: "Find rides" }).tap();
    await expect(page.getByText("Choose a place from the list, or set the pin on the map.")).toBeVisible();
  });

  test("when a finger drags the pin beyond the edge of the map, the map follows", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium");
    await choosePlace(page, "airport", airport);
    await pinOf(page, airport).scrollIntoViewIfNeeded();
    const [start, pin] = [(await chosenPlace(page))!, (await pinOf(page, airport).boundingBox())!];
    await swipe(page, pin.x + 22, pin.y + 20, 0, -200);
    await expectPlace(page, airport, shifted(start, 0, -200));
    await expect(pinOf(page, airport)).toBeInViewport();
  });

  test("one finger scrolls past the map, and moves the pin when it starts on the pin", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium");
    const scrolled = () => page.evaluate(() => window.scrollY);

    await choosePlace(page, "airport", airport);
    await expect(pinOf(page, airport)).toBeVisible();
    const start = (await chosenPlace(page))!;

    // The map in the middle of the screen, with more of the page above and below it.
    await mapOf(page, airport).evaluate((map) => window.scrollBy(0, map.getBoundingClientRect().top - 200));
    const [top, map] = [await scrolled(), (await mapOf(page, airport).boundingBox())!];
    await swipe(page, map.x + 40, map.y + 200, 0, -120);
    await expect.poll(scrolled).toBeGreaterThan(top + 60);
    expect(await chosenPlace(page)).toEqual(start);

    await pinOf(page, airport).scrollIntoViewIfNeeded();
    // After a swipe, a page goes on for a moment, and more slowly towards the end.
    await expect
      .poll(async () => {
        const earlier = await scrolled();
        await page.waitForTimeout(200);
        return (await scrolled()) - earlier;
      })
      .toBe(0);
    const [before, pin] = [await scrolled(), (await pinOf(page, airport).boundingBox())!];
    await swipe(page, pin.x + 22, pin.y + 20, 60, 70);
    await expectPlace(page, airport, shifted(start, 60, 70));
    expect(await scrolled()).toBe(before);
  });
});
