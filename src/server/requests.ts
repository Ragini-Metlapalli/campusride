import { and, asc, desc, eq, ne } from "drizzle-orm";
import { noSeatForNow } from "@/messages";
import { groupState } from "@/rules/groups";
import { isRequestId, requestState } from "@/rules/requests";
import { db, type Database, type Transaction } from "./db";
import { memberships, notifications, requests, users } from "./db/schema";
import { changeMembers, confirmStudent, findGroupsForJourney, lockGroup, lockStudent, notify } from "./memberships";
import { Refusal } from "./refusal";

/**
 * Saves a request, and tells the organiser. Whether the student may ask is checked by askToJoin, which is
 * the only one who calls this apart from the demo data script.
 */
export async function addRequest(tx: Transaction, studentId: string, group: { id: string; organiserId: string }) {
  await tx.insert(requests).values({ groupId: group.id, userId: studentId });
  // Someone can ask, take it back, and ask again. The organiser only needs the latest news about it.
  await tx
    .delete(notifications)
    .where(and(eq(notifications.kind, "asked"), eq(notifications.personId, studentId), eq(notifications.groupId, group.id)));
  await notify(tx, [group.organiserId], { kind: "asked", personId: studentId, groupId: group.id });
}

/** Takes back the request that the student has waiting in a group. */
export function withdrawRequest(studentId: string, groupId: string) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const group = await lockGroup(tx, groupId);
    const last = group && (await findRequest(tx, studentId, groupId));
    const notWaiting = "This request is already closed, so there’s nothing to cancel.";
    if (!last) throw new Refusal(409, notWaiting);
    // Whoever was accepted and is not in any more has nothing to cancel either.
    const isIn = and(eq(memberships.groupId, groupId), eq(memberships.userId, studentId));
    if (last.status === "approved" && (await tx.$count(memberships, isIn)) > 0) {
      throw new Refusal(409, "Too late to cancel. Your request has already been accepted.");
    }
    refuseUnlessWaiting({ ...last, departsAt: group.departsAt }, new Date(), notWaiting);
    await endRequest(tx, last.id, "withdrawn");
  });
}

/** What an organiser reads if a request has ended. It does not say why, because that is up to the student (REQ-20). */
const notWaitingAnyMore = "This request was cancelled.";

/** The organiser has ended it by booking or by cancelling the group, for example on another device. */
const closedAlready = "This request is closed. New people can’t join this ride any more.";

/** Gives the student who asked a seat, if the request still waits and the group has room. Only for the organiser. */
export function approveRequest(organiserId: string, requestId: string) {
  return changeMembers(async (tx) => {
    const { id, studentId, group, now, isAnswered } = await lockRequest(tx, organiserId, requestId, "approved");
    if (isAnswered) return;
    const { isFull, isAccepting } = groupState(group, now);
    if (isFull) throw new Refusal(409, noSeatForNow);
    if (!isAccepting) throw new Refusal(409, closedAlready);
    // Being confirmed elsewhere ends a request, so this does not happen. If it ever does, the organiser
    // must not learn about the other group, which confirmStudent would name.
    const isRidingElsewhere = (await findGroupsForJourney(tx, studentId, group, now)).length > 0;
    if (isRidingElsewhere) throw new Refusal(409, notWaitingAnyMore);

    await endRequest(tx, id, "approved");
    await confirmStudent(tx, studentId, group, now, { kind: "approved", personId: organiserId });
  });
}

/** Turns down the student who asked, and tells them. Only for the organiser. */
export function rejectRequest(organiserId: string, requestId: string) {
  return changeMembers(async (tx) => {
    const { id, studentId, group, isAnswered } = await lockRequest(tx, organiserId, requestId, "rejected");
    if (isAnswered) return;
    await endRequest(tx, id, "rejected");
    await notify(tx, [studentId], { kind: "rejected", personId: organiserId, groupId: group.id });
  });
}

/**
 * The first steps of every answer to a request. Locks the student who asked, and then the group (DEC-18).
 * The status of the request is read only after that, because another action may have ended it while this
 * one was waiting. An answer is about the student. If they took this request back and asked again in the
 * meantime, it counts for the new one. "isAnswered" means that the organiser gave the same answer before.
 * Then there is nothing left to do, for example because the first reply got lost and they pressed again.
 */
async function lockRequest(tx: Transaction, organiserId: string, requestId: string, answer: "approved" | "rejected") {
  const columns = { studentId: requests.userId, groupId: requests.groupId };
  const [asked] = isRequestId(requestId)
    ? await tx.select(columns).from(requests).where(eq(requests.id, Number(requestId)))
    : [];
  if (asked) await lockStudent(tx, asked.studentId);
  const group = asked && (await lockGroup(tx, asked.groupId));
  // For everyone but the organiser, it is as if there were no such request (REQ-20).
  if (!asked || group?.organiserId !== organiserId) {
    throw new Refusal(404, "We couldn’t find this request. Reload the page to see what’s new.");
  }
  const now = new Date();
  const { id, status } = (await findRequest(tx, asked.studentId, asked.groupId))!;
  const isAnswered = status === answer;
  if (!isAnswered) {
    if (status === "approved") throw new Refusal(409, "You’ve already accepted this request.");
    if (status === "rejected") throw new Refusal(409, "You’ve already declined this request.");
    if (status === "closed") throw new Refusal(409, closedAlready);
    refuseUnlessWaiting({ status, departsAt: group.departsAt }, now, notWaitingAnyMore);
  }
  return { id, studentId: asked.studentId, group, now, isAnswered };
}

function refuseUnlessWaiting(request: Parameters<typeof requestState>[0], now: Date, message: string) {
  const { state } = requestState(request, now);
  if (state === "expired") throw new Refusal(409, "This request has expired.");
  if (state !== "waiting") throw new Refusal(409, message);
}

async function endRequest(tx: Transaction, id: number, status: "approved" | "rejected" | "withdrawn") {
  await tx.update(requests).set({ status }).where(eq(requests.id, id));
}

/** The last request of a student in a group, if there is one. */
export async function findRequest(database: Database, studentId: string, groupId: string) {
  const [last] = await database
    .select({ id: requests.id, status: requests.status })
    .from(requests)
    .where(and(eq(requests.userId, studentId), eq(requests.groupId, groupId)))
    .orderBy(desc(requests.id))
    .limit(1);
  return last;
}

/**
 * Who has asked to join a group, and what became of it. It is only for its organiser (REQ-20). Nobody
 * leaves this list or changes places in it. Otherwise the buttons of the next student could end up under
 * the finger of an organiser who presses twice. The email address is there only for as long as the
 * organiser can still say yes. "gone" is someone who was accepted and is not in the group any more. The
 * organiser is not in the list, although they may have asked before they took over.
 */
export async function findRequestsFor(group: { id: string; departsAt: Date }, organiserId: string, now: Date) {
  const all = await db
    .select({ id: requests.id, studentId: requests.userId, status: requests.status, name: users.name, email: users.email, seat: memberships.id })
    .from(requests)
    .innerJoin(users, eq(users.id, requests.userId))
    .leftJoin(memberships, and(eq(memberships.groupId, requests.groupId), eq(memberships.userId, requests.userId)))
    .where(and(eq(requests.groupId, group.id), ne(requests.userId, organiserId)))
    .orderBy(asc(requests.id));
  // Someone can ask more than once. The last request counts, in the place of the first one.
  const lastOfEach = new Map(all.map((request) => [request.studentId, request]));
  return [...lastOfEach.values()].map(({ id, status, name, email, seat }) => {
    const { state } = requestState({ status, departsAt: group.departsAt }, now);
    return { id, state: state === "approved" && seat === null ? ("gone" as const) : state, name, email: state === "waiting" ? email : null };
  });
}
