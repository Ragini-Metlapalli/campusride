import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { groupState } from "@/rules/groups";
import { placeInput } from "@/rules/places";
import { formatTime, fromIndianTime, hour } from "@/rules/time";
import { isSameJourney } from "@/rules/trips";
import { db } from "@/server/db";
import { accounts, attempts, demoMark, groups, memberships, sessions, users } from "@/server/db/schema";
import { demoAccounts } from "../../scripts/demo-accounts";
import { markAsDemo, resetDemoData } from "../../scripts/demo-data";
import { demoGroups } from "../../scripts/demo-groups";
import { person } from "../steps/people";
import { sendSignIn } from "./requests";

// Whatever a test here does, the next file starts with a marked and fresh database.
afterAll(async () => {
  await db.insert(demoMark).values({}).onConflictDoNothing();
  await resetDemoData();
});

const people = () =>
  db
    .select({ id: users.id, name: users.name, email: users.email, phone: users.phone, role: users.role })
    .from(users)
    .orderBy(users.id);

test("TEST-5: no phone number in the demo can be a real Indian mobile number", async () => {
  const phones = (await people()).map(({ phone }) => phone);
  expect(phones).toHaveLength(demoAccounts.length);
  for (const phone of phones) expect(phone).toMatch(/^0\d{9}$/);
  expect(new Set(phones).size).toBe(phones.length);
});

test("there are a few students and exactly one administrator, and all of them can sign in", async () => {
  const roles = (await people()).map(({ role }) => role);
  expect(roles.filter((role) => role === "admin")).toHaveLength(1);
  expect(roles.filter((role) => role === "student").length).toBeGreaterThanOrEqual(3);

  for (const { name } of demoAccounts) {
    expect((await sendSignIn(person(name.split(" ")[0]!))).status, name).toBe(200);
  }
});

test("students cannot sign in as the administrator with their own password", async () => {
  const response = await sendSignIn({ email: person("Latha").email, password: person("Priya").password });
  expect(response.status).toBe(401);
});

test("TEST-7: two resets give the same data, remove everything else, and keep the mark", async () => {
  await resetDemoData();
  const first = await people();
  const [mark] = await db.select().from(demoMark);

  // Traces of people using the demo.
  await sendSignIn(person("Priya"));
  await db.update(users).set({ name: "Changed" });
  await db.insert(users).values({ id: "extra", name: "Extra", email: "extra@campusride.example" });
  const groupsBefore = await db.select({ id: groups.id, departsAt: groups.departsAt }).from(groups).orderBy(groups.id);
  await db.update(groups).set({ organiserId: "extra", placeName: "Changed" });

  await resetDemoData();
  expect(await people()).toEqual(first);
  expect(await db.select({ id: groups.id, departsAt: groups.departsAt }).from(groups).orderBy(groups.id)).toEqual(groupsBefore);
  expect(await db.$count(groups, eq(groups.placeName, "Changed"))).toBe(0);
  expect(await db.$count(accounts)).toBe(first.length);
  expect(await db.$count(sessions)).toBe(0);
  expect(await db.$count(attempts)).toBe(0);
  expect(await db.select().from(demoMark)).toEqual([mark]);
});

test("TEST-7: without the demo mark, the safety check stops the reset, and nothing changes", async () => {
  await db.update(users).set({ name: "A real person" });
  await db.delete(demoMark);
  const before = await db.select().from(users).orderBy(users.id);

  await expect(resetDemoData()).rejects.toThrow("not marked as a demo");
  expect(await db.select().from(users).orderBy(users.id)).toEqual(before);
  expect(await db.$count(accounts)).toBe(before.length);

  // Nor can a database with people in it be marked by mistake.
  await expect(markAsDemo()).rejects.toThrow("already has accounts");
  expect(await db.$count(demoMark)).toBe(0);
});

test("the mark can be set once, on an empty database, and setting it again changes nothing", async () => {
  await db.delete(memberships);
  await db.delete(groups);
  await db.delete(users);
  await db.delete(demoMark);
  await markAsDemo();
  const marked = await db.select().from(demoMark);
  expect(marked).toHaveLength(1);

  await markAsDemo();
  expect(await db.select().from(demoMark)).toEqual(marked);
  await expect(db.insert(demoMark).values({ onlyRow: false })).rejects.toThrow();
});

test.each(["00:00", "06:45", "13:20", "22:59", "23:59"])("TEST-88: the start state follows the rules, also when the reset runs at %s", async (time) => {
  const now = fromIndianTime("2027-01-31", time);
  const start = demoGroups(now);
  const [past, upcoming] = [start.filter(({ departsAt }) => departsAt < now), start.filter(({ departsAt }) => departsAt >= now)];

  // Every upcoming group can still be used for a while. The only past one is over for good.
  for (const { departsAt } of upcoming) expect(departsAt.getTime() - now.getTime()).toBeGreaterThan(6 * hour);
  for (const { departsAt } of past) expect(now.getTime() - departsAt.getTime()).toBeGreaterThan(24 * hour);
  expect(past).toHaveLength(1);

  for (const group of start) {
    expect(group.people.length, group.id).toBeLessThanOrEqual(group.seats);
    expect(placeInput.safeParse(group.place).success, group.id).toBe(true);
    for (const other of start) {
      const shared = other === group ? [] : group.people.filter((name) => other.people.includes(name));
      if (shared.length > 0) expect(isSameJourney(group, other), `${group.id} and ${other.id}`).toBe(false);
    }
  }
  // These three can look for a group at once.
  for (const name of ["priya", "rohan", "ananya"]) expect(upcoming.flatMap(({ people }) => people)).not.toContain(name);

  // The database accepts it as well, and has exactly these people in the groups.
  await resetDemoData(now);
  const saved = await db.select().from(memberships).orderBy(memberships.id);
  expect(saved.map(({ groupId, userId }) => `${groupId} ${userId}`)).toEqual(
    start.flatMap(({ id, people }) => people.map((name) => `${id} demo-${name}`)),
  );
});

test("REQ-23: the start state covers the main situations", () => {
  const now = new Date();
  const states = demoGroups(now).map((group) => ({ ...group, ...groupState({ ...group, members: group.people.length }, now) }));
  const upcoming = states.filter(({ hasDeparted }) => !hasDeparted);
  expect(upcoming.some(({ seatsLeft }) => seatsLeft === 1), "almost full").toBe(true);
  expect(upcoming.some(({ isFull, showsNumbers }) => isFull && showsNumbers), "settled").toBe(true);
  expect(new Set(upcoming.map(({ direction }) => direction)).size, "both directions").toBe(2);
  expect(states.some(({ hasDeparted }) => hasDeparted), "in the past").toBe(true);
  expect(upcoming.some(({ departsAt }) => formatTime(departsAt).endsWith("am") && departsAt.getUTCHours() >= 18), "after midnight").toBe(true);
});
