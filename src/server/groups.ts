import { randomBytes } from "node:crypto";
import { and, asc, between, eq, gt, notExists, sql } from "drizzle-orm";
import type { z } from "zod";
import { alreadyRiding } from "@/messages";
import { groupState, isGroupId, visibleTo, type groupInput } from "@/rules/groups";
import { requestState } from "@/rules/requests";
import { isSameJourney, rankResults, searchPeriod, type Trip } from "@/rules/trips";
import { settings } from "@/settings";
import type { User } from "./current-user";
import { db, type Transaction } from "./db";
import { groups, memberships, requests, users } from "./db/schema";
import { changeMembers, confirmStudent, findGroupsForJourney, findRides, lockGroup, lockStudent, tripColumns } from "./memberships";
import { withoutValues } from "./reason-of";
import { Refusal } from "./refusal";
import { addRequest, findRequest, findRequestsFor } from "./requests";

const { maxNewPerDay } = settings.group;

export type NewGroup = z.infer<ReturnType<typeof groupInput>>;

/**
 * Creates a group with the student as its organiser and first member (REQ-5). Returns its ID.
 * "requestsToWithdraw" is how many of their waiting requests the student has agreed to give up.
 */
export function createGroup(studentId: string, { requestsToWithdraw = 0, ...details }: NewGroup) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const isRecent = and(eq(groups.organiserId, studentId), gt(groups.createdAt, sql`now() - interval '1 day'`));
    if ((await tx.$count(groups, isRecent)) >= maxNewPerDay) {
      throw new Refusal(429, `You’ve reached the limit of ${maxNewPerDay} new groups a day. Join one, or try again tomorrow.`);
    }
    // Part of a link that students share, so it is short and has only letters and digits.
    const id = randomBytes(8).toString("hex");
    const withdrawn = (await addGroup(tx, studentId, { ...details, id }, new Date())).length;
    // Nobody gives up a request without knowing it. This undoes everything, and the form can ask the student.
    if (withdrawn > requestsToWithdraw) throw new Refusal(409, stillWaiting(withdrawn), { requestsToWithdraw: withdrawn });
    return id;
  });
}

function stillWaiting(count: number) {
  const [from, what] = count === 1 ? ["1 group", "that request"] : [`${count} groups`, "those requests"];
  return `You’re still waiting to hear from ${from} for this trip. If you start your own, we’ll cancel ${what}.`;
}

/** Saves a group with its organiser, and returns what confirmStudent does. The demo data script uses it too. */
export async function addGroup(
  tx: Transaction,
  organiserId: string,
  { place, campusPoint, ...details }: NewGroup & { id: string },
  now: Date,
) {
  await tx.insert(groups).values({
    ...details,
    organiserId,
    placeName: place.name,
    placeLatitude: place.latitude,
    placeLongitude: place.longitude,
    campusLatitude: campusPoint.latitude,
    campusLongitude: campusPoint.longitude,
  });
  return confirmStudent(tx, organiserId, { ...details, place, campusPoint }, now, { kind: "created" });
}

/**
 * What joining a group and asking to join it have in common. "enter" does the rest. It runs only if
 * the student is not in the group yet, and the group still takes people (REQ-6).
 */
function enterGroup(
  studentId: string,
  groupId: string,
  enter: (tx: Transaction, group: NonNullable<Awaited<ReturnType<typeof lockGroup>>>, now: Date) => Promise<unknown>,
) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const group = await lockGroup(tx, groupId);
    if (!group) throw new Refusal(404, "We couldn’t find this group. The link may be out of date.");

    // Someone who presses the button twice is in the group after the first time, which is what they wanted.
    const isMember = and(eq(memberships.groupId, groupId), eq(memberships.userId, studentId));
    if ((await tx.$count(memberships, isMember)) > 0) return;

    // The clock is read only now, because waiting for the locks can take a moment.
    const now = new Date();
    const { hasDeparted, hasClosed, isFull } = groupState(group, now);
    if (hasDeparted) throw new Refusal(409, "This cab just left.");
    if (hasClosed) throw new Refusal(409, "This group just closed.");
    if (isFull) throw new Refusal(409, "This group just filled up.");

    await enter(tx, group, now);
  });
}

/** Gives the student a seat in an open group (REQ-6). */
export function joinGroup(studentId: string, groupId: string) {
  return enterGroup(studentId, groupId, async (tx, group, now) => {
    // approveRequest is the only way into any other group (REQ-7).
    if (group.joining !== "open") throw new Refusal(409, "Send a request first. The organiser decides who joins.");
    await confirmStudent(tx, studentId, group, now);
  });
}

/** Asks the organiser of an approval-based group for a seat (REQ-7). */
export function askToJoin(studentId: string, groupId: string) {
  return enterGroup(studentId, groupId, async (tx, group, now) => {
    if (group.joining !== "approval") throw new Refusal(409, "No request needed. You can join this group right away.");

    const last = await findRequest(tx, studentId, groupId);
    // Someone who presses the button twice is waiting after the first time, which is what they wanted.
    if (last?.status === "waiting") return;
    if (last?.status === "rejected") {
      throw new Refusal(409, "The organiser declined your request for this cab. Try another group, or start your own.");
    }
    // A request does not secure a seat, so it cannot replace one.
    const yourGroups = await findGroupsForJourney(tx, studentId, group, now);
    if (yourGroups.length > 0) {
      throw new Refusal(409, alreadyRiding, { yourGroups: yourGroups.map(({ id }) => id) });
    }
    await addRequest(tx, studentId, group);
  });
}

/** What every student may see of a group (REQ-20). */
const publicColumns = {
  id: groups.id,
  ...tripColumns,
  seats: groups.seats,
  members: db.$count(memberships, eq(memberships.groupId, groups.id)),
  fare: groups.fare,
  joining: groups.joining,
  organiserId: groups.organiserId,
  organiser: users.name,
  createdAt: groups.createdAt,
};
export const selectGroups = () => db.select(publicColumns).from(groups).innerJoin(users, eq(users.id, groups.organiserId));

export type Group = Awaited<ReturnType<typeof selectGroups>>[number];

/**
 * The groups that a student can join or ask for a trip, and the ones they are already in for this journey
 * (REQ-4). "isAsked" is for those that they have asked and that have not answered yet. "hasRide" is for those
 * that they cannot join because of a ride. It can be another one than for the search, because two groups count
 * as the same journey up to twice as far apart (DEC-4).
 */
export function searchGroups(studentId: string, wanted: Trip, now: Date) {
  return withoutValues(async () => {
    const { from, to } = searchPeriod(wanted.departsAt);
    const wasRejected = and(eq(requests.groupId, groups.id), eq(requests.userId, studentId), eq(requests.status, "rejected"));
    const rejections = db.select({ id: requests.id }).from(requests).where(wasRejected);
    const [candidates, rides, asked] = await Promise.all([
      selectGroups().where(
        and(eq(groups.direction, wanted.direction), between(groups.departsAt, from, to), notExists(rejections)),
      ),
      findRides(db, studentId, now),
      findAskedGroups(studentId, now),
    ]);
    const yours = rides.filter((ride) => isSameJourney(ride, wanted));
    const isIn = (list: { id: string }[], group: Group) => list.some(({ id }) => id === group.id);
    const open = candidates
      .filter((group) => groupState(group, now).isAccepting && !isIn(yours, group))
      .map((group) => ({
        ...group,
        isAsked: isIn(asked, group),
        hasRide: rides.some((ride) => isSameJourney(ride, group)),
      }));
    return { ...rankResults(open, wanted), yours };
  });
}

/**
 * One group, with only what this user may see of the people in it. Nothing if it does not exist.
 * "yourGroups" are the ones that keep the user from joining, because they are for the same journey.
 * "yourRequest" is the last one of this user, and "requests" are those that the organiser sees.
 */
export function findGroup(groupId: string, viewer: Pick<User, "id" | "role">, now: Date) {
  return withoutValues(async () => {
    if (!isGroupId(groupId)) return undefined;
    const [[group], everyone, lastRequest] = await Promise.all([
      selectGroups().where(eq(groups.id, groupId)),
      db
        .select({ id: users.id, name: users.name, phone: users.phone })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(eq(memberships.groupId, groupId))
        .orderBy(asc(memberships.id)),
      findRequest(db, viewer.id, groupId),
    ]);
    if (!group) return undefined;

    const state = groupState(group, now);
    const isMember = everyone.some(({ id }) => id === viewer.id);
    const sees = visibleTo({ isMember, isOrganiser: group.organiserId === viewer.id, role: viewer.role }, state);
    const people = everyone.map(({ id, name, phone }) => ({
      name,
      isYou: id === viewer.id,
      isOrganiser: id === group.organiserId,
      phone: sees.numbers ? phone : null,
    }));
    const yourGroups = isMember ? [] : await findGroupsForJourney(db, viewer.id, group, now);
    return {
      ...group,
      ...state,
      isMember,
      yourGroups,
      yourRequest: lastRequest ? requestState({ ...lastRequest, departsAt: group.departsAt }, now) : null,
      people: sees.names ? people : null,
      requests: sees.requests ? await findRequestsFor(group, now) : null,
    };
  });
}

/** The groups that a student is in: the upcoming ones, soonest first, and the past ones, latest first (REQ-18). */
export function findTrips(studentId: string, now: Date) {
  return withoutValues(async () => {
    const trips = await selectGroups()
      .innerJoin(memberships, and(eq(memberships.groupId, groups.id), eq(memberships.userId, studentId)))
      .orderBy(asc(groups.departsAt));
    return {
      upcoming: trips.filter(({ departsAt }) => departsAt > now),
      past: trips.filter(({ departsAt }) => departsAt <= now).reverse(),
    };
  });
}

/**
 * The groups that a student has asked, soonest first, with when each request ends (REQ-18). One whose time
 * has run out stays in the list until the group leaves, because nobody tells the student about it (REQ-7).
 */
export function findAskedGroups(studentId: string, now: Date) {
  return withoutValues(async () => {
    const isWaiting = and(eq(requests.groupId, groups.id), eq(requests.userId, studentId), eq(requests.status, "waiting"));
    const asked = await selectGroups()
      .innerJoin(requests, isWaiting)
      .where(gt(groups.departsAt, now))
      .orderBy(asc(groups.departsAt));
    return asked.map((group) => ({ ...group, ...requestState({ status: "waiting", departsAt: group.departsAt }, now) }));
  });
}
