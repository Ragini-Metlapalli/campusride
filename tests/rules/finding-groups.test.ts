import { inspect } from "node:util";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { hour } from "@/rules/time";
import { db } from "@/server/db";
import { groups, memberships } from "@/server/db/schema";
import { createGroup, findGroup, findTrips, joinGroup, searchGroups } from "@/server/groups";
import { person } from "../steps/people";
import { airport, moved, sampleTrip } from "./sample-trips";

const wanted = sampleTrip();
const morning = new Date(wanted.departsAt.getTime() - 12 * hour);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: morning });
  await db.delete(memberships);
  await db.delete(groups);
});
afterEach(() => void vi.useRealTimers());

/** A group with these people in it, the organiser first. Returns its ID. */
async function group([organiser, ...others]: string[], { seats = 4, ...trip }: Parameters<typeof sampleTrip>[0] & { seats?: number } = {}) {
  const id = await createGroup(person(organiser!).id, { ...sampleTrip(trip), seats, fare: 1200 });
  for (const name of others) await joinGroup(person(name).id, id);
  return id;
}

const search = async (name: string, trip = wanted, now = new Date()) => {
  const { close, other, yours } = await searchGroups(person(name).id, trip, now);
  const ids = (found: { id: string }[]) => found.map(({ id }) => id);
  return { close: ids(close), other: ids(other), yours: ids(yours) };
};
const view = (name: string, id: string, now = new Date()) => findGroup(id, person(name), now);

test("TEST-17 to TEST-21: a search finds the groups that fit, best first, and no others", async () => {
  const later = await group(["Priya", "Meera"], { minutesLater: 45 });
  const sooner = await group(["Ananya"], { minutesLater: -20 });
  const muchLater = await group(["Arjun"], { minutesLater: 7 * 60 + 50 });
  await group(["Vikram"], { minutesLater: 8 * 60 + 10 });
  await group(["Sneha"], { direction: "to_campus" });
  await group(["Nikhil"], { place: moved(airport, { north: 2.1 }) });

  expect(await search("Rohan")).toEqual({ close: [sooner, later], other: [muchLater], yours: [] });
  expect((await searchGroups(person("Rohan").id, wanted, new Date())).close[1]).toMatchObject({
    ...sampleTrip({ minutesLater: 45 }),
    seats: 4,
    members: 2,
    fare: 1200,
    organiser: "Priya Nair",
  });
});

test("each result says whether a ride keeps the student from joining it, also one that does not count for the search", async () => {
  await group(["Priya", "Rohan"], { minutesLater: 17 * 60 });
  const near = await group(["Ananya"], { minutesLater: 3 * 60 });
  const far = await group(["Arjun"], { minutesLater: -60 });
  const { close, yours } = await searchGroups(person("Rohan").id, wanted, new Date());
  expect(yours).toEqual([]);
  expect(close.map(({ id, hasRide }) => [id, hasRide])).toEqual([[far, false], [near, true]]);
  await expect(joinGroup(person("Rohan").id, near)).rejects.toMatchObject({ status: 409 });
  await joinGroup(person("Rohan").id, far);
});

test("TEST-22: groups that are full or past their closing time are not found", async () => {
  await group(["Priya", "Meera"], { seats: 2 });
  const closing = await group(["Ananya"], { minutesLater: -60 });
  const open = await group(["Arjun"]);
  expect((await search("Rohan")).close).toEqual([open, closing]);

  const closingTime = new Date(wanted.departsAt.getTime() - 2 * hour);
  expect((await search("Rohan", wanted, closingTime)).close).toEqual([open]);
});

test("TEST-23: a group that the student is in for this journey is not a result, but is named separately", async () => {
  const [yours, open] = [await group(["Rohan"], { minutesLater: 60 }), await group(["Priya"])];
  expect(await search("Rohan")).toEqual({ close: [open], other: [], yours: [yours] });
  // The same journey reaches further than a search: up to 16 hours.
  expect((await search("Rohan", sampleTrip({ minutesLater: 16 * 60 }))).yours).toEqual([yours]);
  expect((await search("Rohan", sampleTrip({ minutesLater: 18 * 60 }))).yours).toEqual([]);
  // After its departure it does not count any more.
  expect((await search("Rohan", wanted, new Date(wanted.departsAt.getTime() + hour))).yours).toEqual([]);
});

test("TEST-12: an outsider sees the group, but no members and no phone numbers, even when it is full", async () => {
  for (const seats of [4, 2]) {
    const id = await group(["Priya", "Meera"], { seats, minutesLater: seats * 24 * 60 });
    const seen = await view("Rohan", id);
    expect(seen).toMatchObject({ organiser: "Priya Nair", members: 2, seats, fare: 1200, isMember: false, people: null });
    expect(JSON.stringify(seen)).not.toMatch(new RegExp(["Meera", person("Priya").phone, person("Meera").phone].join("|")));
  }
});

test("TEST-12: a member sees the names at once, and the numbers from the closing time until 24 hours after departure", async () => {
  const id = await group(["Priya", "Meera"]);
  const people = async (hoursAfterDeparture: number) =>
    (await view("Meera", id, new Date(wanted.departsAt.getTime() + hoursAfterDeparture * hour)))!.people;
  const hidden = [
    { seatId: expect.any(Number), studentId: null, name: "Priya Nair", isYou: false, isOrganiser: true, phone: null },
    { seatId: expect.any(Number), studentId: null, name: "Meera Iyer", isYou: true, isOrganiser: false, phone: null },
  ];
  const shown = [person("Priya"), person("Meera")].map(({ phone }, index) => ({ ...hidden[index], phone }));
  expect(await people(-1.1)).toEqual(hidden);
  expect(await people(-1)).toEqual(shown);
  expect(await people(23.9)).toEqual(shown);
  expect(await people(24)).toEqual(hidden);
});

test("members of a full group see each other's numbers at once", async () => {
  const id = await group(["Priya", "Meera"], { seats: 2 });
  expect((await view("Priya", id))!.people!.map(({ phone }) => phone)).toEqual([person("Priya").phone, person("Meera").phone]);
});

test("an administrator who is not in the group sees the names, but no phone numbers", async () => {
  const seen = (await view("Latha", await group(["Priya", "Meera"], { seats: 2 })))!;
  expect(seen.people).toMatchObject([{ name: "Priya Nair", phone: null }, { name: "Meera Iyer", phone: null }]);
});

test("REQ-8: a group names the ones that keep this student from joining it", async () => {
  const [yours, open] = [await group(["Rohan"], { minutesLater: 60 }), await group(["Priya"])];
  expect((await view("Rohan", open))!.yourGroups).toMatchObject([{ id: yours }]);
  // Also when nobody could join it any more, so that Rohan is not sent to look for another one.
  const full = await group(["Meera", "Karthik"], { seats: 2, minutesLater: 30 });
  expect((await view("Rohan", full))!.yourGroups).toMatchObject([{ id: yours }]);
  expect((await view("Rohan", yours))!.yourGroups).toEqual([]);
  expect((await view("Ananya", open))!.yourGroups).toEqual([]);
});

test("a group that does not exist is not found, whatever is in the address", async () => {
  for (const id of ["no-such-group", "", "a\u0000b", "../trips", "🚕", "x".repeat(5000)]) {
    expect(await view("Priya", id), id.slice(0, 20)).toBeUndefined();
  }
});

test("when the database fails, a page passes on the reason, but not who is travelling and when", async () => {
  const id = await group(["Rohan"]);
  await db.execute(sql`alter table memberships rename to hidden_memberships`);
  try {
    for (const read of [() => search("Rohan"), () => view("Rohan", id), () => findTrips(person("Rohan").id, morning)]) {
      const error = await read().then(() => undefined, (reason) => reason);
      // What the log would show, with everything that hangs on the error.
      const logged = inspect(error, { depth: 9, showHidden: true });
      expect(logged).toContain('relation "memberships" does not exist');
      expect(logged).not.toMatch(new RegExp(`${person("Rohan").id}|${id}|2027|params`));
    }
  } finally {
    await db.execute(sql`alter table hidden_memberships rename to memberships`);
  }
});

test("TEST-67 and TEST-77: My trips lists upcoming groups, soonest first, and then past ones, latest first", async () => {
  const [last, first, next, later] = [
    await group(["Rohan"], { minutesLater: -24 * 60 }),
    await group(["Priya", "Rohan"]),
    await group(["Ananya", "Rohan"], { minutesLater: 24 * 60 }),
    await group(["Rohan"], { minutesLater: 48 * 60 }),
  ];
  const trips = async (now: Date) => {
    const { upcoming, past } = await findTrips(person("Rohan").id, now);
    return { upcoming: upcoming.map(({ id }) => id), past: past.map(({ id }) => id) };
  };
  expect(await trips(morning)).toEqual({ upcoming: [first, next, later], past: [last] });
  expect(await trips(new Date(wanted.departsAt.getTime() + 25 * hour))).toEqual({ upcoming: [later], past: [next, first, last] });

  // In a departed group, everything stays as it was.
  vi.setSystemTime(wanted.departsAt.getTime() + hour);
  expect(await view("Rohan", first)).toMatchObject({ isMember: true, members: 2, fare: 1200, hasDeparted: true });
  expect(await findTrips(person("Karthik").id, morning)).toEqual({ upcoming: [], past: [], ended: [] });
});
