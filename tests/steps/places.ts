import { expect, type Page, type Request } from "@playwright/test";
import type { Spot, Suggestion } from "@/rules/place-search";
import type { Point } from "@/rules/places";
import { readPoint, readTrip } from "@/rules/trip-address";

/** The field for the end of the trip that is not the campus. */
export const placeField = (page: Page) => page.getByLabel(/^Where (to|from)\?$/);

/** Types into the place field, and chooses the suggestion with this name. */
export async function choosePlace(page: Page, typed: string, name: string) {
  await placeField(page).click();
  await placeField(page).pressSequentially(typed);
  await page.getByRole("option", { name }).click();
  await expect(placeField(page)).toHaveValue(name);
  // Otherwise, the keyboard of a phone would stay open and cover the map.
  await expect(placeField(page)).not.toBeFocused();
}

/** A map is called like the place it shows. */
export const mapOf = (page: Page, place: string) => page.getByRole("group", { name: place, exact: true });
export const pinOf = (page: Page, place: string) => mapOf(page, place).getByRole("application", { name: /^Pin/ });

/** Clicks on the map, this many pixels from its middle. */
export async function clickMap(page: Page, place: string, right = 0, down = 0) {
  const map = mapOf(page, place);
  // A click before the map has loaded would do nothing.
  await map.getByRole("region").waitFor();
  const { width, height } = (await map.boundingBox())!;
  await map.click({ position: { x: width / 2 + right, y: height / 2 + down } });
}

/** Drags the pin by this many pixels. */
export async function dragPin(page: Page, place: string, right: number, down: number) {
  const pin = pinOf(page, place);
  await pin.scrollIntoViewIfNeeded();
  const box = (await pin.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + right, y + down, { steps: 10 });
  await page.mouse.up();
}

/** Presses the button of the form, and returns the request that this sends. Nothing if the form is not complete. */
async function submit(page: Page, isWanted: (request: Request) => boolean) {
  // After the pin was moved, the form waits for the name of the spot.
  const request = page.waitForRequest(isWanted, { timeout: 1_000 }).catch(() => null);
  await page.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  return request;
}

/** The place that the form for a search holds at the moment. Needs holdForms, so that the form stays open. */
export async function chosenPlace(page: Page) {
  const request = await submit(page, (sent) => sent.url().includes("/search?") && sent.url().includes("at="));
  return request && readTrip(Object.fromEntries(new URL(request.url()).searchParams)).place;
}

/** The spot on campus that the form for a new group holds at the moment. */
export async function campusPoint(page: Page): Promise<Point> {
  const request = (await submit(page, (sent) => sent.url().endsWith("/api/groups")))!;
  // Until the answer is there, the form ignores the next press. When it comes, the page scrolls to the message.
  await expect(page.getByRole("button", { name: "Create ride" })).toBeEnabled();
  return request.postDataJSON().campusPoint;
}

/** Keeps the forms open: a search gets no answer, and a new group is not saved. */
export async function holdForms(page: Page) {
  await page.route("**/search?*at=*", () => {});
  await page.route("**/api/groups", (route) => route.fulfill({ status: 409, json: { message: "Not saved" } }));
}

/** Answers instead of the map service, with an empty map. The pin works the same on it, but nobody knows what is there. */
export async function showEmptyMap(page: Page) {
  const layers = [{ id: "background", type: "background", paint: { "background-color": "#f4f0e6" } }];
  await page.route("https://tiles.openfreemap.org/**", (route) => route.fulfill({ json: { version: 8, sources: {}, layers } }));
  await answerSpots(page, () => null);
}

/** Answers instead of the place search. */
export async function answerSearches(page: Page, answer: (text: string) => Suggestion[] | Promise<Suggestion[]>) {
  await page.route("**/api/places?*", async (route) => {
    const text = new URL(route.request().url()).searchParams.get("text")!;
    await route.fulfill({ json: { places: await answer(text) } });
  });
}

/** Answers instead of the place search when a pin was moved. Without an answer, the service knows nothing there. */
export async function answerSpots(page: Page, answer: (point: Point) => Partial<Spot> | null | Promise<Partial<Spot> | null>) {
  await page.route("**/api/places/spot?*", async (route) => {
    const found = await answer(readPoint(new URL(route.request().url()).searchParams.get("at")!)!);
    await route.fulfill({ json: { spot: found && { landmark: "", road: "", address: "", ...found } } });
  });
}

/** Moves the pin by this many steps of 50 pixels, which are about 82 metres each. */
export async function pushPin(page: Page, place: string | RegExp, key: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown", steps: number) {
  await page.getByRole("application", { name: /^Pin/ }).focus();
  for (let count = 0; count < steps; count++) await page.keyboard.press(`Shift+${key}`);
  await expect(placeField(page)).toHaveValue(place);
}
