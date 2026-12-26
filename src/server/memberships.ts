import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import { alreadyRiding } from "@/messages";
import { isGroupId } from "@/rules/groups";
import { searchCircle } from "@/rules/places";
import { isSameJourney, searchPeriod, type Trip } from "@/rules/trips";
import { db, type Database, type Transaction } from "./db";
import { groups, memberships, users } from "./db/schema";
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
    .select({ id: groups.id, ...tripColumns, seats: groups.seats })
    .from(groups)
    .where(eq(groups.id, groupId))
    .for("no key update");
  // Counted by a query of its own, because only that sees who joined while this action was waiting.
  return group && { ...group, members: await tx.$count(memberships, eq(memberships.groupId, groupId)) };
}

/**
 * Confirms a student in a group. This is the only place that does, whether they join it or create
 * it (DEC-15). The student and the group have to be locked, and the group must have a free seat.
 */
export async function confirmStudent(tx: Transaction, studentId: string, group: Trip & { id: string }, now: Date) {
  await finishDepartedGroups(tx, studentId, now);
  const clashes = await findGroupsForJourney(tx, studentId, group, now);
  if (clashes.length > 0) {
    throw new Refusal(409, alreadyRiding, { yourGroups: clashes.map(({ id }) => id) });
  }
  await tx.insert(memberships).values(membership(studentId, group));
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

/** The upcoming groups of a student that are the same journey as a trip (REQ-8), soonest first. */
export async function findGroupsForJourney(database: Database, studentId: string, trip: Trip, now: Date) {
  const upcoming = await database
    .select({ id: groups.id, ...tripColumns })
    .from(memberships)
    .innerJoin(groups, eq(groups.id, memberships.groupId))
    .where(and(eq(memberships.userId, studentId), gt(groups.departsAt, now)))
    .orderBy(asc(groups.departsAt));
  return upcoming.filter((group) => isSameJourney(group, trip));
}

/** Groups that have departed do not count any more (REQ-8), so the rule of the database has to ignore them too. */
async function finishDepartedGroups(tx: Transaction, studentId: string, now: Date) {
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
