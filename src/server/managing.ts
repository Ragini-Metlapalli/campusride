import { and, asc, eq, ne } from "drizzle-orm";
import { markedFields, rideHasLeft, rideNotFound, rideWasCancelled } from "@/messages";
import { groupState, whyLocked, type BookingStatus, type GroupChanges } from "@/rules/groups";
import { listOf } from "@/rules/text";
import { formatMoment, inSentence } from "@/rules/time";
import { endsOf, type Trip } from "@/rules/trips";
import type { Transaction } from "./db";
import { groups, memberships, requests, users } from "./db/schema";
import { closeGroup, closeRequests, endMembership, findExit } from "./leaving";
import {
  changeMembers,
  findGroupsForJourney,
  findRequestsForJourney,
  finishDepartedGroups,
  lockGroup,
  lockStudent,
  membership,
  membersOf,
  notify,
  type LockedGroup,
} from "./memberships";
import { Refusal } from "./refusal";

/* What only the organiser can do with a group, until departure (REQ-11). */

/** Locks a group for its organiser. For everyone else, and for a group that has ended or left, it stops here. */
async function lockOwnGroup(tx: Transaction, organiserId: string, groupId: string) {
  const group = await lockGroup(tx, groupId);
  if (!group) throw new Refusal(404, rideNotFound);
  // Also for someone who was the organiser until a moment ago.
  if (group.organiserId !== organiserId) throw new Refusal(403, "You don’t manage this ride.");
  const now = new Date();
  const state = groupState(group, now);
  if (!state.isActive) throw new Refusal(409, rideWasCancelled);
  if (state.hasDeparted) throw new Refusal(409, rideHasLeft);
  return { group, state, now };
}

/**
 * Cancels a group for everyone in it. "named" are the people whose names the organiser has read. If somebody
 * else is in it by now, the organiser is asked again.
 */
export function cancelGroup(organiserId: string, groupId: string, named: string[]) {
  return changeMembers(async (tx) => {
    const before = await lockGroup(tx, groupId);
    // Pressing the button twice is fine.
    if (before?.organiserId === organiserId && before.status === "cancelled") return;

    const { group, now } = await lockOwnGroup(tx, organiserId, groupId);
    const others = (await membersOf(tx, groupId)).filter((id) => id !== organiserId);
    if (others.some((id) => !named.includes(id))) {
      const names = await tx
        .select({ name: users.name })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(and(eq(memberships.groupId, groupId), ne(memberships.userId, organiserId)))
        .orderBy(asc(memberships.id));
      const seats = names.length === 1 ? "seat" : "seats";
      const message = `Someone else has just joined. ${listOf(names.map(({ name }) => name))} will lose their ${seats}. Do you still want to cancel?`;
      throw new Refusal(409, message, { agree: { others } });
    }
    await closeGroup(tx, group, "cancelled", organiserId, now);
  });
}

/** Removes a member, who cannot come back. */
export function removeMember(organiserId: string, groupId: string, studentId: string) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const { group, now } = await lockOwnGroup(tx, organiserId, groupId);
    if (studentId === organiserId) throw new Refusal(409, "You can’t remove yourself. Leave the ride instead.");

    const isMember = and(eq(memberships.groupId, groupId), eq(memberships.userId, studentId));
    if ((await tx.$count(memberships, isMember)) === 0) {
      const exit = await findExit(tx, studentId, groupId);
      // Pressing the button twice is fine. If they went by themselves, they could come back, and the organiser has to know.
      if (exit === "removed") return;
      if (!exit) throw new Refusal(409, "This person isn’t in your ride.");
      // By name, because the organiser may have chosen somebody else while this is still on the page.
      const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, studentId));
      throw new Refusal(409, `${person!.name} has already left your ride.`);
    }
    await endMembership(tx, group, studentId, "removed", now);
  });
}

/**
 * Changes a group. The date, the time, and the places only as long as nobody else counts on them (DEC-9), and
 * the seats and the fare until departure. If anything is refused, nothing is saved.
 */
export function changeGroup(organiserId: string, groupId: string, { seats, fare, ...changes }: GroupChanges) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, organiserId);
    const { group, state, now } = await lockOwnGroup(tx, organiserId, groupId);

    const { departure = group.departsAt, place = group.place, campusPoint = group.campusPoint } = changes;
    const trip = { direction: group.direction, place, campusPoint, departsAt: departure };
    // A form can send back what it was given. That is not a change.
    const isNewTrip = !isSameTrip(trip, group);
    if (isNewTrip) await moveGroup(tx, organiserId, group, trip, state.hasClosed, now);

    if (seats !== undefined && seats < group.members) {
      const message = `${group.members} people are already in, so choose at least ${group.members} seats.`;
      throw new Refusal(409, markedFields, { problems: { seats: message } });
    }
    const [newSeats, newFare] = [seats ?? group.seats, fare === undefined ? group.fare : fare];
    if (newSeats === group.seats && newFare === group.fare) return;
    await tx.update(groups).set({ seats: newSeats, fare: newFare }).where(eq(groups.id, groupId));
    const others = (await membersOf(tx, groupId)).filter((id) => id !== organiserId);
    await notify(tx, others, { kind: "changed", personId: organiserId, groupId });
  });
}

/**
 * Says how far the booking is (REQ-13). Starting it closes the group, so whoever still waits for an answer is
 * told. Going back opens it again, unless it is full or about to leave.
 */
export function setBooking(organiserId: string, groupId: string, booking: BookingStatus) {
  return changeMembers(async (tx) => {
    const { group, now } = await lockOwnGroup(tx, organiserId, groupId);
    if (group.booking === booking) return;
    await tx.update(groups).set({ booking }).where(eq(groups.id, groupId));
    const others = (await membersOf(tx, groupId)).filter((id) => id !== organiserId);
    const about = { personId: organiserId, groupId };
    await notify(tx, others, { ...about, kind: booking === "not_booked" ? "booking_stopped" : booking });
    if (booking !== "not_booked") await notify(tx, await closeRequests(tx, group, now), { ...about, kind: "closed" });
  });
}

const isSameTrip = (a: Trip, b: Trip) =>
  a.departsAt.getTime() === b.departsAt.getTime() &&
  a.place.name === b.place.name &&
  [a.place, a.campusPoint].every((point, index) => {
    const other = [b.place, b.campusPoint][index]!;
    return point.latitude === other.latitude && point.longitude === other.longitude;
  });

/** Gives a group another time or other places, if nobody else counts on it and the organiser is free then. */
async function moveGroup(tx: Transaction, organiserId: string, group: LockedGroup, trip: Trip, hasClosed: boolean, now: Date) {
  const isWaiting = and(eq(requests.groupId, group.id), eq(requests.status, "waiting"));
  const reason = whyLocked({ hasClosed, members: group.members, waiting: await tx.$count(requests, isWaiting) });
  // "isLocked" tells the form not to offer them any more.
  if (reason) throw new Refusal(409, reason, { isLocked: true });

  await finishDepartedGroups(tx, organiserId, now);
  const whichRide = ({ departsAt, ...ends }: Trip) => `the ride to ${endsOf({ ...ends }).to}, ${inSentence(formatMoment(departsAt, now))}`;
  const ride = (await findGroupsForJourney(tx, organiserId, trip, now)).find(({ id }) => id !== group.id);
  if (ride) throw new Refusal(409, `You already have a ride around that time: ${whichRide(ride)}.`, { yourGroups: [ride.id] });
  const [asked] = await findRequestsForJourney(tx, organiserId, trip, now);
  if (asked) {
    throw new Refusal(409, `You’ve asked to join another ride around that time: ${whichRide(asked)}. Cancel that request first.`, {
      yourGroups: [asked.groupId],
    });
  }

  const { place, campusPoint, departsAt } = trip;
  await tx
    .update(groups)
    .set({
      departsAt,
      placeName: place.name,
      placeLatitude: place.latitude,
      placeLongitude: place.longitude,
      campusLatitude: campusPoint.latitude,
      campusLongitude: campusPoint.longitude,
    })
    .where(eq(groups.id, group.id));
  // The seat of the organiser has copies of these, for the rule against a second seat (DEC-19).
  const { direction, area, period } = membership(organiserId, { ...trip, id: group.id });
  await tx.update(memberships).set({ direction, area, period }).where(eq(memberships.groupId, group.id));
}
