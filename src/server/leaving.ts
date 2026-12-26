import { and, desc, eq } from "drizzle-orm";
import { rideHasLeft, rideNotFound } from "@/messages";
import { groupState, leavingTerms, meansMore, type LeavingTerms, type waysOut } from "@/rules/groups";
import type { Database, Transaction } from "./db";
import { formerMembers, groups, memberships, requests } from "./db/schema";
import { changeMembers, lockGroup, lockStudent, membersOf, notify, type LockedGroup } from "./memberships";
import { Refusal } from "./refusal";

/**
 * Gives up the student's seat, until departure (REQ-10). "seen" is what they have read about it. If
 * leaving means more by now, for example because they have become the organiser, they are asked again.
 */
export function leaveGroup(studentId: string, groupId: string, seen: LeavingTerms = { booking: "not_booked", outcome: "cancel" }) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const group = await lockGroup(tx, groupId);
    if (!group) throw new Refusal(404, rideNotFound);
    const isMember = and(eq(memberships.groupId, groupId), eq(memberships.userId, studentId));
    // Someone who presses the button twice is out after the first time, which is what they wanted.
    if ((await tx.$count(memberships, isMember)) === 0) return;

    const now = new Date();
    if (groupState(group, now).hasDeparted) throw new Refusal(409, rideHasLeft);
    const terms = leavingTerms(group, studentId);
    // The page then shows what has changed.
    if (meansMore(terms, seen)) throw new Refusal(409, "This ride has just changed. Do you still want to leave?", { agree: { seen: terms } });
    await endMembership(tx, group, studentId, "left", now);
  });
}

/**
 * Ends the seat of a member before departure. This is the only place that does (DEC-15). The student and the
 * group have to be locked. If the organiser goes, whoever joined first takes over (DEC-6). If nobody is left,
 * the group ends. The others are told (REQ-17), and so is someone who was removed. The organiser who did that
 * knows it already.
 */
export async function endMembership(
  tx: Transaction,
  group: LockedGroup,
  studentId: string,
  how: Exclude<(typeof waysOut)[number], "cancelled">,
  now: Date,
) {
  await tx.delete(memberships).where(and(eq(memberships.groupId, group.id), eq(memberships.userId, studentId)));
  const [first, ...others] = await membersOf(tx, group.id);
  // Without anyone else, leaving is the same as cancelling, and My trips says so (REQ-18).
  await tx.insert(formerMembers).values({ groupId: group.id, userId: studentId, how: first ? how : "cancelled" });
  if (!first) return closeGroup(tx, group, "cancelled", studentId, now);

  const about = { groupId: group.id };
  if (group.organiserId !== studentId) {
    const isRemoved = how === "removed";
    if (isRemoved) await notify(tx, [studentId], { ...about, kind: "removed", personId: group.organiserId });
    const toTell = [first, ...others].filter((id) => !isRemoved || id !== group.organiserId);
    return notify(tx, toTell, { ...about, kind: "left", personId: studentId });
  }
  // The new organiser has to find out whether the booking still stands (REQ-10).
  const bookingReopened = group.booking === "booked";
  await tx.update(groups).set({ organiserId: first, ...(bookingReopened && { booking: "booking" as const }) }).where(eq(groups.id, group.id));
  await notify(tx, [first], { ...about, kind: "took_over", personId: studentId, bookingReopened });
  await notify(tx, others, { ...about, kind: "organiser_left", personId: first, bookingReopened });
}

/** How a student last stopped being a member of a group. Nothing if they never did. */
export async function findExit(database: Database, studentId: string, groupId: string) {
  const [last] = await database
    .select({ how: formerMembers.how })
    .from(formerMembers)
    .where(and(eq(formerMembers.groupId, groupId), eq(formerMembers.userId, studentId)))
    .orderBy(desc(formerMembers.id))
    .limit(1);
  return last?.how;
}

/**
 * Ends a group for everyone who is in it or waits for an answer, and tells them, apart from whoever did it.
 * This is the only place that does (DEC-15). The group has to be locked.
 */
export async function closeGroup(
  tx: Transaction,
  group: LockedGroup,
  status: "cancelled" | "disabled",
  actorId: string,
  now: Date,
) {
  await tx.update(groups).set({ status }).where(eq(groups.id, group.id));
  const members = await tx.delete(memberships).where(eq(memberships.groupId, group.id)).returning({ id: memberships.userId });
  if (members.length > 0) {
    await tx.insert(formerMembers).values(members.map(({ id }) => ({ groupId: group.id, userId: id, how: "cancelled" as const })));
  }
  const toTell = [...members.map(({ id }) => id), ...(await closeRequests(tx, group, now))].filter((id) => id !== actorId);
  await notify(tx, toTell, { kind: "cancelled", personId: actorId, groupId: group.id });
}

/**
 * Ends the requests that still wait in a group, and returns whose they were. After the closing time, there are
 * none, because they have run out by then, and nobody is told about that (REQ-7).
 */
export async function closeRequests(tx: Transaction, group: LockedGroup, now: Date) {
  if (groupState(group, now).hasClosed) return [];
  const closed = await tx
    .update(requests)
    .set({ status: "closed" })
    .where(and(eq(requests.groupId, group.id), eq(requests.status, "waiting")))
    .returning({ id: requests.userId });
  return closed.map(({ id }) => id);
}
