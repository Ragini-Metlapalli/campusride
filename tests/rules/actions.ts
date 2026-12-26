import { setTimeout as wait } from "node:timers/promises";
import { and, desc, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { hour } from "@/rules/time";
import { isSameJourney } from "@/rules/trips";
import { db } from "@/server/db";
import { groups, memberships, notifications, requests } from "@/server/db/schema";
import { askToJoin, createGroup, findGroup, joinGroup, type NewGroup } from "@/server/groups";
import { tripColumns } from "@/server/memberships";
import { approveRequest, rejectRequest, withdrawRequest } from "@/server/requests";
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

type Changes = Parameters<typeof sampleTrip>[0] & Partial<Pick<NewGroup, "seats" | "fare" | "joining" | "requestsToWithdraw">>;

/** The group counts as an older one, so that a test with many rounds does not run into the limit for one day. */
export async function create(organiser: string, { seats = 4, fare, joining, requestsToWithdraw, ...trip }: Changes = {}) {
  const id = await createGroup(person(organiser).id, { ...sampleTrip(trip), seats, fare, joining, requestsToWithdraw });
  await db.update(groups).set({ createdAt: sql`now() - interval '2 days'` }).where(eq(groups.id, id));
  return id;
}

/** A group whose organiser decides who joins. */
export const createForApproval = (organiser: string, changes: Changes = {}) => create(organiser, { ...changes, joining: "approval" });

export const join = (name: string, groupId: string) => joinGroup(person(name).id, groupId);

/** Returns the ID of the request, which the organiser needs for the answer. */
export async function ask(name: string, groupId: string) {
  await askToJoin(person(name).id, groupId);
  const isTheirs = and(eq(requests.userId, person(name).id), eq(requests.groupId, groupId));
  const [last] = await db.select({ id: requests.id }).from(requests).where(isTheirs).orderBy(desc(requests.id)).limit(1);
  return String(last?.id);
}

export const withdraw = (name: string, groupId: string) => withdrawRequest(person(name).id, groupId);
export const approve = (organiser: string, requestId: string) => approveRequest(person(organiser).id, requestId);
export const reject = (organiser: string, requestId: string) => rejectRequest(person(organiser).id, requestId);

/** What a user gets to see of a group. */
export const view = async (name: string, groupId: string, now = new Date()) => (await findGroup(groupId, person(name), now))!;

export const membersOf = async (groupId: string) =>
  (await db.select().from(memberships).where(eq(memberships.groupId, groupId)).orderBy(memberships.id)).map(({ userId }) => userId);

/** What the database holds about the requests of a student, in the order in which they asked. */
export const requestsOf = async (name: string) =>
  (await db.select().from(requests).where(eq(requests.userId, person(name).id)).orderBy(requests.id)).map(({ status }) => status);

/** The refusal that leads a student to the groups they are already in for the journey. */
export const clash = (...yourGroups: string[]) => ({ status: 409, more: { yourGroups } });
export const full = { status: 409, message: "This group just filled up." };
/** What an organiser is told when a request has ended. */
export const noLongerActive = { status: 409, message: "This request was cancelled. Maybe they found another ride." };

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

/** What has to be true after every action, whatever else happened at the same moment. */
export async function expectNoMixUp() {
  const [everyGroup, seats, asked, told] = await Promise.all([
    db.select({ id: groups.id, ...tripColumns, seats: groups.seats, joining: groups.joining, organiserId: groups.organiserId }).from(groups),
    db.select().from(memberships),
    db.select().from(requests),
    db.select().from(notifications),
  ]);
  const trip = new Map(everyGroup.map((group) => [group.id, group]));
  const sorted = (people: { userId: string }[]) => people.map(({ userId }) => userId).sort();

  for (const group of everyGroup) {
    const [members, requested, news] = [seats, asked, told].map((all) => all.filter(({ groupId }) => groupId === group.id)) as [
      typeof seats,
      typeof asked,
      typeof told,
    ];
    expect(members.length, "seats taken").toBeLessThanOrEqual(group.seats);
    // Whoever has a seat was told so exactly once, and nobody else was.
    expect(sorted(news.filter(({ kind }) => ["created", "joined", "approved"].includes(kind)))).toEqual(sorted(members));
    if (group.joining === "approval") {
      const approved = requested.filter(({ status }) => status === "approved");
      expect(sorted([{ userId: group.organiserId }, ...approved]), "the organiser and whoever was approved").toEqual(sorted(members));
    }
  }
  for (const seat of seats) {
    const isForSameJourney = (other: { userId: string; groupId: string }) =>
      other.userId === seat.userId && isSameJourney(trip.get(other.groupId)!, trip.get(seat.groupId)!);
    expect(seats.filter(isForSameJourney), "groups for one journey").toHaveLength(1);
    expect(asked.filter((request) => request.status === "waiting" && isForSameJourney(request)), "requests left waiting").toEqual([]);
  }
}
