import { and, asc, eq, gt, inArray, lte, ne, sql } from "drizzle-orm";
import { alreadyRiding } from "@/messages";
import { isGroupId } from "@/rules/groups";
import { searchCircle } from "@/rules/places";
import { requestState } from "@/rules/requests";
import { isSameJourney, searchPeriod, type Trip } from "@/rules/trips";
import { db, type Database, type Transaction } from "./db";
import { groups, memberships, notifications, requests, users } from "./db/schema";
import { firstCause } from "./reason-of";
import { Refusal } from "./refusal";

/** The columns of a group that make up its trip. */
export const tripColumns = {
  direction: groups.direction,
  place: { name: groups.placeName, latitude: groups.placeLatitude, longitude: groups.placeLongitude },
  campusPoint: { latitude: groups.campusLatitude, longitude: groups.campusLongitude },
  departsAt: groups.departsAt,
};

/**
 * Runs an action that changes who is in a group (DEC-18). Everything in it is saved together, or
 * nothing if it throws. Every action locks in the same order: first the student, then the groups.
 * If the database still finds two actions that wait for each other, it stops one of them, and that
 * one is tried once more.
 */
export async function changeMembers<Result>(action: (tx: Transaction) => Promise<Result>) {
  try {
    return await db.transaction(action);
  } catch (error) {
    const deadlock = "40P01";
    if (firstCause(error).code !== deadlock) throw error;
    return db.transaction(action);
  }
}

/** Makes other actions of the same student wait, so that they cannot join two groups at once. */
export async function lockStudent(tx: Transaction, studentId: string) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, studentId)).for("no key update");
}

/** Makes everyone else who wants to change this group wait. Nothing if there is no such group. */
export async function lockGroup(tx: Transaction, groupId: string) {
  if (!isGroupId(groupId)) return undefined;
  const [group] = await tx
    .select({
      id: groups.id,
      ...tripColumns,
      status: groups.status,
      seats: groups.seats,
      fare: groups.fare,
      joining: groups.joining,
      booking: groups.booking,
      organiserId: groups.organiserId,
    })
    .from(groups)
    .where(eq(groups.id, groupId))
    .for("no key update");
  // Counted by a query of its own, because only that sees who joined while this action was waiting.
  return group && { ...group, members: await tx.$count(memberships, eq(memberships.groupId, groupId)) };
}

/** Locks several groups, always in the same order, so that two actions never wait for each other. */
export async function lockGroups(tx: Transaction, groupIds: string[]) {
  const locked = new Map<string, LockedGroup>();
  for (const id of [...new Set(groupIds)].sort()) {
    const group = await lockGroup(tx, id);
    if (group) locked.set(id, group);
  }
  return locked;
}

/** Who is in a group, by ID. Whoever joined first comes first. */
export async function membersOf(tx: Transaction, groupId: string) {
  const members = await tx
    .select({ id: memberships.userId })
    .from(memberships)
    .where(eq(memberships.groupId, groupId))
    .orderBy(asc(memberships.id));
  return members.map(({ id }) => id);
}

export type LockedGroup = NonNullable<Awaited<ReturnType<typeof lockGroup>>>;

/**
 * Confirms a student in a group. This is the only place that does, whether they join it, create it,
 * or are approved (DEC-15). The student and the group have to be locked, and the group must have a
 * free seat. "how" is for the notifications. If the organiser approved the student, "personId" is the
 * organiser.
 *
 * The student has a seat now, so their other requests for the same journey are withdrawn (REQ-8). They
 * are told about all of this, and so are the other members. Returns the IDs of the groups whose
 * requests were withdrawn.
 */
export async function confirmStudent(
  tx: Transaction,
  studentId: string,
  group: Trip & { id: string },
  now: Date,
  how: { kind: "created" | "joined" | "approved"; personId?: string } = { kind: "joined" },
) {
  await finishDepartedGroups(tx, studentId, now);
  const clashes = await findGroupsForJourney(tx, studentId, group, now);
  if (clashes.length > 0) {
    throw new Refusal(409, alreadyRiding, { yourGroups: clashes.map(({ id }) => id) });
  }
  await tx.insert(memberships).values(membership(studentId, group));
  const withdrawnFrom = await withdrawRequests(tx, studentId, group, now);

  await notify(tx, [studentId], { ...how, groupId: group.id, withdrawnFrom });
  const others = await tx
    .select({ id: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.groupId, group.id), ne(memberships.userId, studentId)));
  // An organiser who has just said yes knows it already.
  const toTell = others.map(({ id }) => id).filter((id) => id !== how.personId);
  await notify(tx, toTell, { kind: "new_member", personId: studentId, groupId: group.id });
  return withdrawnFrom;
}

/** The requests that a student has waiting for a journey. */
export async function findRequestsForJourney(tx: Transaction, studentId: string, trip: Trip, now: Date) {
  const waiting = await tx
    .select({ id: requests.id, groupId: requests.groupId, status: requests.status, ...tripColumns })
    .from(requests)
    .innerJoin(groups, eq(groups.id, requests.groupId))
    .where(and(eq(requests.userId, studentId), eq(requests.status, "waiting")));
  return waiting.filter((asked) => requestState(asked, now).state === "waiting" && isSameJourney(asked, trip));
}

/** Withdraws them. Returns the IDs of their groups. */
async function withdrawRequests(tx: Transaction, studentId: string, trip: Trip, now: Date) {
  const forJourney = await findRequestsForJourney(tx, studentId, trip, now);
  // The status is checked again, because whoever closes one of those groups at this moment ends its requests too.
  const isWaiting = eq(requests.status, "waiting");
  const withdrawn = await tx
    .update(requests)
    .set({ status: "withdrawn" })
    .where(and(inArray(requests.id, forJourney.map(({ id }) => id)), isWaiting))
    .returning({ groupId: requests.groupId });
  return withdrawn.map(({ groupId }) => groupId);
}

/**
 * Tells people what happened (REQ-17). It is part of the action itself, so neither the change nor the
 * notifications can be saved without the other. Nobody is told about what they did themselves, except
 * that a student is always told that they have a seat.
 */
export async function notify(
  tx: Transaction,
  userIds: string[],
  what: Omit<typeof notifications.$inferInsert, "userId">,
) {
  if (userIds.length === 0) return;
  await tx.insert(notifications).values(userIds.map((userId) => ({ ...what, userId })));
}

/** A new row for a student in a group, with the copies that the rule against a second seat compares. */
export function membership(studentId: string, group: Trip & { id: string }) {
  const { x, y, radius } = searchCircle(group.place);
  const { from, to } = searchPeriod(group.departsAt);
  return {
    groupId: group.id,
    userId: studentId,
    direction: group.direction,
    area: sql`circle(point(${x}, ${y}), ${radius})`,
    period: sql`tstzrange(${from}, ${to}, '[]')`,
  };
}

/** The upcoming groups that a student is in, soonest first. */
export function findRides(database: Database, studentId: string, now: Date) {
  return database
    .select({ id: groups.id, ...tripColumns })
    .from(memberships)
    .innerJoin(groups, eq(groups.id, memberships.groupId))
    .where(and(eq(memberships.userId, studentId), gt(groups.departsAt, now)))
    .orderBy(asc(groups.departsAt));
}

/** Those of them that are the same journey as a trip (REQ-8). */
export async function findGroupsForJourney(database: Database, studentId: string, trip: Trip, now: Date) {
  return (await findRides(database, studentId, now)).filter((ride) => isSameJourney(ride, trip));
}

/** Groups that have departed do not count any more (REQ-8), so the rule of the database has to ignore them too. */
export async function finishDepartedGroups(tx: Transaction, studentId: string, now: Date) {
  await tx
    .update(memberships)
    .set({ finished: true })
    .from(groups)
    .where(
      and(
        eq(memberships.userId, studentId),
        eq(memberships.finished, false),
        eq(groups.id, memberships.groupId),
        lte(groups.departsAt, now),
      ),
    );
}
