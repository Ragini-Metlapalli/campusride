import { randomBytes } from "node:crypto";
import { and, asc, between, eq, gt, sql } from "drizzle-orm";
import type { z } from "zod";
import { groupState, isGroupId, visibleTo, type groupInput } from "@/rules/groups";
import { rankResults, searchPeriod, type Trip } from "@/rules/trips";
import { settings } from "@/settings";
import type { User } from "./current-user";
import { db, type Transaction } from "./db";
import { groups, memberships, users } from "./db/schema";
import { changeMembers, confirmStudent, findGroupsForJourney, lockGroup, lockStudent, tripColumns } from "./memberships";
import { withoutValues } from "./reason-of";
import { Refusal } from "./refusal";

const { maxNewPerDay } = settings.group;

export type NewGroup = z.infer<ReturnType<typeof groupInput>>;

/** Creates a group with the student as its organiser and first member (REQ-5). Returns its ID. */
export function createGroup(studentId: string, details: NewGroup) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const isRecent = and(eq(groups.organiserId, studentId), gt(groups.createdAt, sql`now() - interval '1 day'`));
    if ((await tx.$count(groups, isRecent)) >= maxNewPerDay) {
      throw new Refusal(429, `You’ve started ${maxNewPerDay} groups in one day, and that’s the most. Join one, or try again tomorrow.`);
    }
    // Part of a link that students share, so it is short and has only letters and digits.
    const id = randomBytes(8).toString("hex");
    await addGroup(tx, studentId, { ...details, id }, new Date());
    return id;
  });
}

/** Saves a group with its organiser. The demo data script uses it too. */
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
  await confirmStudent(tx, organiserId, { ...details, place, campusPoint }, now);
}

/** Gives the student a seat, if the group still takes people (REQ-6). */
export function joinGroup(studentId: string, groupId: string) {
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

    await confirmStudent(tx, studentId, group, now);
  });
}

/** What every student may see of a group (REQ-20). */
const publicColumns = {
  id: groups.id,
  ...tripColumns,
  seats: groups.seats,
  members: db.$count(memberships, eq(memberships.groupId, groups.id)),
  fare: groups.fare,
  organiserId: groups.organiserId,
  organiser: users.name,
  createdAt: groups.createdAt,
};
const selectGroups = () => db.select(publicColumns).from(groups).innerJoin(users, eq(users.id, groups.organiserId));

export type Group = Awaited<ReturnType<typeof selectGroups>>[number];

/** The groups that a student can join for a trip, and the ones they are already in for this journey (REQ-4). */
export function searchGroups(studentId: string, wanted: Trip, now: Date) {
  return withoutValues(async () => {
    const { from, to } = searchPeriod(wanted.departsAt);
    const [candidates, yours] = await Promise.all([
      selectGroups().where(and(eq(groups.direction, wanted.direction), between(groups.departsAt, from, to))),
      findGroupsForJourney(db, studentId, wanted, now),
    ]);
    const isYours = (group: Group) => yours.some(({ id }) => id === group.id);
    const open = candidates.filter((group) => groupState(group, now).isAccepting && !isYours(group));
    return { ...rankResults(open, wanted), yours };
  });
}

/**
 * One group, with only what this user may see of the people in it. Nothing if it does not exist.
 * "yourGroups" are the ones that keep the user from joining, because they are for the same journey.
 */
export function findGroup(groupId: string, viewer: Pick<User, "id" | "role">, now: Date) {
  return withoutValues(async () => {
    if (!isGroupId(groupId)) return undefined;
    const [[group], everyone] = await Promise.all([
      selectGroups().where(eq(groups.id, groupId)),
      db
        .select({ id: users.id, name: users.name, phone: users.phone })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(eq(memberships.groupId, groupId))
        .orderBy(asc(memberships.id)),
    ]);
    if (!group) return undefined;

    const state = groupState(group, now);
    const isMember = everyone.some(({ id }) => id === viewer.id);
    const sees = visibleTo({ isMember, role: viewer.role }, state);
    const people = everyone.map(({ id, name, phone }) => ({
      name,
      isYou: id === viewer.id,
      isOrganiser: id === group.organiserId,
      phone: sees.numbers ? phone : null,
    }));
    const yourGroups = isMember ? [] : await findGroupsForJourney(db, viewer.id, group, now);
    return { ...group, ...state, isMember, yourGroups, people: sees.names ? people : null };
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
