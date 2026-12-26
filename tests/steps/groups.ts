import { expect, type Page } from "@playwright/test";
import { findCommonPlaces } from "@/rules/common-places";
import { SEARCH_PATH } from "@/rules/paths";
import { day, toIndianTime } from "@/rules/time";
import { campusCentre, withTrip, type TripDraft } from "@/rules/trip-address";
import { db } from "@/server/db";
import { groups, memberships } from "@/server/db/schema";
import { confirmStudent } from "@/server/memberships";
import { addDemoGroups } from "../../scripts/demo-data";
import { person } from "./people";

/** Puts the groups back to the start state of the demo. Everyone stays signed in. */
export async function resetGroups() {
  await db.transaction(async (tx) => {
    await tx.delete(memberships);
    await tx.delete(groups);
    await addDemoGroups(tx, new Date());
  });
}

/** The date this many days after today, as a date field needs it. */
export function dateIn(days: number) {
  return toIndianTime(new Date(Date.now() + days * day)).date;
}

/** A trip from campus to the airport tomorrow at 11:45 pm, apart from what is changed. */
export function tripTomorrow(changes: Partial<TripDraft> = {}): TripDraft {
  return {
    direction: "from_campus",
    place: findCommonPlaces("airport")[0]!,
    campusPoint: campusCentre,
    departure: { date: dateIn(1), time: "23:45" },
    ...changes,
  };
}

/** The same trip, the way the server uses it, for this many milliseconds from now. */
export function tripAt(fromNow: number) {
  const { direction, place, campusPoint } = tripTomorrow();
  return { direction, place: place!, campusPoint, departsAt: new Date(Date.now() + fromNow) };
}

/** Puts a student in a group, also when it has closed already. */
export async function memberOf(id: string, name: string, trip: ReturnType<typeof tripAt>) {
  await db.transaction((tx) => confirmStudent(tx, person(name).id, { ...trip, id }, new Date()));
}

/** Opens the results of a search directly, without filling in the form. */
export async function openResults(page: Page, changes?: Partial<TripDraft>) {
  await page.goto(withTrip(SEARCH_PATH, tripTomorrow(changes)));
}

/** Opens a group from a list by its time, for example "12:30 am". */
export async function openGroup(page: Page, time: string) {
  await page.getByRole("listitem").filter({ hasText: time }).getByRole("link").click();
  await page.getByRole("heading", { level: 1, name: "Ride to" }).waitFor();
  // Nobody reads a page in less than half a second, so its buttons do not react before.
  await page.waitForTimeout(600);
}

/** Asks to join the group at this address. */
export async function ask(page: Page, address: string) {
  await page.goto(address);
  await page.getByRole("button", { name: "Request to join" }).click();
  await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
}

export async function join(page: Page) {
  await page.getByRole("button", { name: "Join this ride" }).click();
}

/** The line on the page of a ride that says how far the booking is. Its organiser reads the same in one more place. */
export const bookingStatus = (page: Page, label: string) =>
  page.getByRole("paragraph").filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) });

/** Chooses how far the booking is, on the page for it. */
export async function chooseBooking(page: Page, label: string) {
  await page.getByRole("heading", { name: "Update booking status" }).waitFor();
  await page.locator("label").filter({ hasText: new RegExp(`^\\s*${label}`) }).click();
}
