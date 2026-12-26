import { setTimeout as wait } from "node:timers/promises";
import { and, desc, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { closingTime, type BookingStatus, type LeavingTerms } from "@/rules/groups";
import { hour } from "@/rules/time";
import { searchCircle } from "@/rules/places";
import { isSameJourney, searchPeriod } from "@/rules/trips";
import { db } from "@/server/db";
import { formerMembers, groups, memberships, notifications, requests } from "@/server/db/schema";
import { askToJoin, createGroup, findGroup, joinGroup, type NewGroup } from "@/server/groups";
import { leaveGroup } from "@/server/leaving";
import { cancelGroup, changeGroup, removeMember, setBooking } from "@/server/managing";
import { tripColumns } from "@/server/memberships";
import { approveRequest, rejectRequest, withdrawRequest } from "@/server/requests";
import { demoAccounts } from "../../scripts/demo-accounts";
import { person } from "../steps/people";
import { sampleTrip } from "./sample-trips";

/*
 * What students do, in short, for example: await join("Rohan", await create("Priya")). Every group leaves
 * for the airport at 11:45 pm, apart from what is changed.
 */

/** Every test of a file starts without groups, at 11:45 am on the day of the trip. */
export function startEachTestInTheMorning() {
  beforeEach(async () => {
    // Only the clock of the app stands still. The database and the network go on as usual.
    vi.useFakeTimers({ toFake: ["Date"], now: sampleTrip().departsAt.getTime() - 12 * hour });
    await db.delete(memberships);
    await db.delete(groups);
  });
  afterEach(() => void vi.useRealTimers());
}

type Changes = Parameters<typeof sampleTrip>[0] & Partial<Pick<NewGroup, "seats" | "fare" | "joining" | "requestsToWithdraw" | "leaving">>;

/** The group counts as an older one, so that a test with many rounds does not run into the limit for one day. */
export async function create(organiser: string, { seats = 4, fare, joining, requestsToWithdraw, leaving, ...trip }: Changes = {}) {
  const id = await createGroup(person(organiser).id, { ...sampleTrip(trip), seats, fare, joining, requestsToWithdraw, leaving });
  await db.update(groups).set({ createdAt: sql`now() - interval '2 days'` }).where(eq(groups.id, id));
  return id;
}

/** A group whose organiser decides who joins. */
export const createForApproval = (organiser: string, changes: Changes = {}) => create(organiser, { ...changes, joining: "approval" });

/** Without names, the organiser has read about everyone. */
export const cancel = (organiser: string, groupId: string, named = demoAccounts.map(({ name }) => name.split(" ")[0]!)) =>
  cancelGroup(person(organiser).id, groupId, named.map((name) => person(name).id));
export const remove = (organiser: string, groupId: string, name: string) => removeMember(person(organiser).id, groupId, person(name).id);
export const change = (organiser: string, groupId: string, changes: Parameters<typeof changeGroup>[2]) =>
  changeGroup(person(organiser).id, groupId, changes);
export const book = (organiser: string, groupId: string, booking: BookingStatus) => setBooking(person(organiser).id, groupId, booking);
export const leave = (name: string, groupId: string, seen?: LeavingTerms) => leaveGroup(person(name).id, groupId, seen);
export const join = (name: string, groupId: string, seen?: Parameters<typeof joinGroup>[2]) => joinGroup(person(name).id, groupId, seen);
/** Leaves the other groups for this one, in one step. */
export const switchTo = (name: string, groupId: string, ...leaving: string[]) =>
  join(name, groupId, { leaving: leaving.map((id) => ({ id, seen: { booking: "not_booked", outcome: "cancel" } })) });

/** Returns the ID of the request, which the organiser needs for the answer. */
export async function ask(name: string, groupId: string, seen?: Parameters<typeof askToJoin>[2]) {
  await askToJoin(person(name).id, groupId, seen);
  const isTheirs = and(eq(requests.userId, person(name).id), eq(requests.groupId, groupId));
  const [last] = await db.select({ id: requests.id }).from(requests).where(isTheirs).orderBy(desc(requests.id)).limit(1);
  return String(last?.id);
}

export const withdraw = (name: string, groupId: string) => withdrawRequest(person(name).id, groupId);
export const approve = (organiser: string, requestId: string) => approveRequest(person(organiser).id, requestId);
export const reject = (organiser: string, requestId: string) => rejectRequest(person(organiser).id, requestId);

const firstName = (userId: string | null) => demoAccounts.find((account) => account.id === userId)?.name.split(" ")[0] ?? "";

/** Who was told what since the last time, for example "Priya: left Rohan". */
export async function news() {
  const told = await db.delete(notifications).returning();
  return told.map(({ userId, kind, personId }) => `${firstName(userId)}: ${kind} ${firstName(personId)}`.trim()).sort();
}

/** A group with these people in it. The first one is the organiser. */
export async function groupOf([organiser, ...others]: string[], changes?: Changes) {
  const groupId = await create(organiser!, changes);
  for (const name of others) await join(name, groupId);
  return groupId;
}

/** What the database holds about a group, and the first names of those in it, the one who joined first at the front. */
export const saved = async (groupId: string) => (await db.select().from(groups).where(eq(groups.id, groupId)))[0]!;
export const namesIn = async (groupId: string) => (await membersOf(groupId)).map(firstName);

/** What a user gets to see of a group. */
export const view = async (name: string, groupId: string, now = new Date()) => (await findGroup(groupId, person(name), now))!;

export const membersOf = async (groupId: string) =>
  (await db.select().from(memberships).where(eq(memberships.groupId, groupId)).orderBy(memberships.id)).map(({ userId }) => userId);

/** What the database holds about the requests of a student, in the order in which they asked. */
export const requestsOf = async (name: string) =>
  (await db.select().from(requests).where(eq(requests.userId, person(name).id)).orderBy(requests.id)).map(({ status }) => status);

/** The refusal that leads a student to the groups they are already in for the journey. */
export const clash = (...yourGroups: string[]) => ({ status: 409, more: { yourGroups } });
export const full = { status: 409, message: "This ride just filled up." };
/** What an organiser is told when a request has ended. */
export const noLongerActive = { status: 409, message: "This request was cancelled." };

/** Starts all actions at once, and tells apart what worked and what was refused. */
export async function atOnce(actions: (() => Promise<unknown>)[]) {
  const results = await Promise.allSettled(actions.map((action) => action()));
  return {
    done: results.filter(({ status }) => status === "fulfilled"),
    refused: results.flatMap((result) => (result.status === "rejected" ? [result.reason] : [])),
  };
}

/**
 * Starts two actions at almost the same moment. From round to round, the other one goes first, and the
 * second one follows after 0 to 4 milliseconds, so that they meet at many different points. Started
 * together every time, the action with fewer queries would nearly always win.
 */
export function race(round: number, one: () => Promise<unknown>, other: () => Promise<unknown>) {
  const [first, second] = round % 2 ? [one, other] : [other, one];
  const gap = Math.floor(round / 2) % 5;
  return atOnce([first, gap === 0 ? second : () => wait(gap).then(second)]);
}

/** Waits until an action stands still, because someone else holds what it needs. */
export const untilSomeoneWaits = () =>
  vi.waitFor(
    async () => {
      const isWaiting = sql`datname = current_database() and wait_event_type = 'Lock'`;
      expect((await db.execute(sql`select from pg_stat_activity where ${isWaiting}`)).rows).toHaveLength(1);
    },
    { timeout: 4_000 },
  );

/** Whether requests could still wait in a group. After its closing time they have run out, and stay as they are. */
const closesLater = ({ departsAt }: { departsAt: Date }) => new Date() < closingTime(departsAt);

/** What has to be true after every action, whatever else happened at the same moment. */
export async function expectNoMixUp() {
  const [everyGroup, seats, asked, told, gone] = await Promise.all([
    db.select({ id: groups.id, ...tripColumns, seats: groups.seats, joining: groups.joining, status: groups.status, booking: groups.booking, organiserId: groups.organiserId, startedBy: groups.startedBy }).from(groups),
    db.select().from(memberships),
    db.select().from(requests),
    db.select().from(notifications),
    db.select().from(formerMembers),
  ]);
  const trip = new Map(everyGroup.map((group) => [group.id, group]));
  const sorted = (people: { userId: string }[]) => people.map(({ userId }) => userId).sort();

  for (const group of everyGroup) {
    const [members, requested, news, former] = [seats, asked, told, gone].map((all) => all.filter(({ groupId }) => groupId === group.id)) as [
      typeof seats,
      typeof asked,
      typeof told,
      typeof gone,
    ];
    const everIn = sorted([...members, ...former]);
    expect(members.length, "seats taken").toBeLessThanOrEqual(group.seats);
    // A group has an organiser who is in it, or it has ended. Then nobody has a seat in it or waits for one.
    if (group.status === "active") expect(sorted(members), "the organiser is in").toContain(group.organiserId);
    else expect([...members, ...requested.filter(({ status }) => status === "waiting" && closesLater(group))], "after the end").toEqual([]);
    if (group.booking !== "not_booked" && closesLater(group)) {
      expect(requested.filter(({ status }) => status === "waiting"), "waiting while they book").toEqual([]);
    }
    // Whoever got a seat was told so once each time, and nobody else was.
    expect(sorted(news.filter(({ kind }) => ["created", "joined", "approved"].includes(kind)))).toEqual(everIn);
    if (group.joining === "approval") {
      const approved = requested.filter(({ status }) => status === "approved");
      expect(sorted([{ userId: group.startedBy }, ...approved]), "whoever started it, and whoever was approved").toEqual(everIn);
    }
  }
  for (const seat of seats) {
    expect(gone.filter(({ how, ...other }) => how === "removed" && other.userId === seat.userId && other.groupId === seat.groupId), "back after a removal").toEqual([]);
    // The copies for the rule against a second seat fit the group (DEC-19). The database returns the circle as numbers.
    const { direction, place, departsAt } = trip.get(seat.groupId)!;
    const { x, y, radius } = seat.area as unknown as ReturnType<typeof searchCircle>;
    const copiedStart = new Date(/^\["([^"]+)"/.exec(seat.period)![1]!);
    expect({ direction: seat.direction, x, y, radius, start: copiedStart }).toEqual({ direction, ...searchCircle(place), start: searchPeriod(departsAt).from });
    const isForSameJourney = (other: { userId: string; groupId: string }) =>
      other.userId === seat.userId && isSameJourney(trip.get(other.groupId)!, trip.get(seat.groupId)!);
    expect(seats.filter(isForSameJourney), "groups for one journey").toHaveLength(1);
    expect(asked.filter((request) => request.status === "waiting" && isForSameJourney(request)), "requests left waiting").toEqual([]);
  }
}
