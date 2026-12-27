import { and, asc, eq, inArray } from "drizzle-orm";
import { cancelBookingToo, willBeTold } from "@/messages";
import { closingTime, leavingTerms } from "@/rules/groups";
import { formatMoment, inSentence } from "@/rules/time";
import type { Trip } from "@/rules/trips";
import type { Database, Transaction } from "./db";
import { groups, memberships, requests, users } from "./db/schema";
import { endMembership } from "./leaving";
import { findGroupsForJourney, type LockedGroup } from "./memberships";

/**
 * The groups that a student would have to leave for a trip, and what that means, in words (REQ-9). The page asks
 * with this text, and the server asks again with it if something has changed.
 */
export async function describeRides(
  database: Database,
  studentId: string,
  trip: Trip,
  now: Date,
  instead: "join this one" | "create a new one" = "join this one",
) {
  const rides = await findGroupsForJourney(database, studentId, trip, now);
  if (rides.length === 0) return [];
  const ids = rides.map(({ id }) => id);
  const [states, people, asking] = [
    await database.select({ id: groups.id, booking: groups.booking, organiserId: groups.organiserId }).from(groups).where(inArray(groups.id, ids)),
    await database
      .select({ groupId: memberships.groupId, id: users.id, name: users.name })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(inArray(memberships.groupId, ids))
      .orderBy(asc(memberships.id)),
    await database
      .select({ groupId: requests.groupId, name: users.name })
      .from(requests)
      .innerJoin(users, eq(users.id, requests.userId))
      .where(and(inArray(requests.groupId, ids), eq(requests.status, "waiting")))
      .orderBy(asc(requests.id)),
  ];
  return rides.map((ride) => {
    const { booking, organiserId } = states.find(({ id }) => id === ride.id)!;
    const members = people.filter(({ groupId }) => groupId === ride.id);
    // Whoever joined first takes over.
    const next = members.find(({ id }) => id !== studentId);
    const when = inSentence(formatMoment(ride.departsAt, now));
    // By its time and its organiser. The destination is the same, or close by.
    const organiser = members.find(({ id }) => id === organiserId)?.name;
    let text = `You’ll leave your current ride with ${organiser} (${when}) and ${instead}.`;
    if (organiserId === studentId) {
      text = next
        ? `You’ll ${instead}, and ${next.name} will take over your current ride (${when}).`
        : `Your current ride (${when}) will be cancelled, because nobody else is in it.`;
      // Once it has closed, their requests have run out, and nobody is told about that (REQ-7).
      const waiting = asking.filter(({ groupId }) => groupId === ride.id && now < closingTime(ride.departsAt));
      if (!next && waiting.length > 0) text += ` ${willBeTold(waiting.map(({ name }) => name))}`;
    }
    let warning = {
      not_booked: "",
      booking: " Booking for your current ride has already started.",
      booked: " Your current ride is already booked.",
    }[booking];
    // The same advice as on the page for leaving.
    if (organiserId === studentId && !next && warning) warning = ` ${cancelBookingToo}`;
    if (organiserId === studentId && next && booking === "booked") warning += ` Share the booking details with ${next.name} before you switch.`;
    return { id: ride.id, seen: leavingTerms({ booking, organiserId, members: members.length }, studentId), text: text + warning };
  });
}

/** Leaves these groups for another one. The student and all of the groups have to be locked. */
export async function leaveRides(tx: Transaction, studentId: string, rides: Map<string, LockedGroup>, now: Date) {
  for (const ride of rides.values()) await endMembership(tx, ride, studentId, "left", now);
}
