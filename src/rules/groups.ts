import { z } from "zod";
import { settings } from "@/settings";
import { hour } from "./time";
import { toTrip, tripFields } from "./trips";

const { minSeats, maxSeats, minFareRupees, maxFareRupees, closesHoursBeforeDeparture, contactHoursAfterDeparture } =
  settings.group;

/** How students get into a group: at once, or only when the organiser says yes. It is never changed later (REQ-5). */
export const joiningTypes = ["open", "approval"] as const;

/** Whether a group could have this ID. An address can hold anything, even characters that the database refuses. */
export function isGroupId(text: string) {
  return /^[a-z0-9-]{1,50}$/.test(text);
}

/** How long before its departure a group closes, for the middle of a sentence. */
export const timeBeforeDeparture = closesHoursBeforeDeparture === 1 ? "an hour" : `${closesHoursBeforeDeparture} hours`;

/** When a group stops accepting people (REQ-12). */
export function closingTime(departsAt: Date) {
  return new Date(departsAt.getTime() - closesHoursBeforeDeparture * hour);
}

/**
 * Where a group stands at a given moment. It is worked out from the departure time whenever it is
 * needed, instead of being saved, so it can never be out of date (DEC-20).
 */
export function groupState({ departsAt, seats, members }: { departsAt: Date; seats: number; members: number }, now: Date) {
  const isFull = members >= seats;
  const hasClosed = now >= closingTime(departsAt);
  const hasDeparted = now >= departsAt;
  const contactEnds = new Date(departsAt.getTime() + contactHoursAfterDeparture * hour);
  return {
    seatsLeft: seats - members,
    isFull,
    hasClosed,
    hasDeparted,
    /** Whether a student can still join (REQ-6). */
    isAccepting: !isFull && !hasClosed,
    /** Whether the members can see each other's phone numbers (REQ-14). */
    showsNumbers: (isFull || hasClosed) && now < contactEnds,
  };
}

export function seatsText(seatsLeft: number) {
  return `${seatsLeft} ${seatsLeft === 1 ? "seat" : "seats"} left`;
}

/** What someone may see of the people in a group (REQ-20). Everyone else sees only the organiser's name. */
export function visibleTo(
  viewer: { isMember: boolean; isOrganiser: boolean; role: string },
  { showsNumbers }: Pick<ReturnType<typeof groupState>, "showsNumbers">,
) {
  return {
    names: viewer.isMember || viewer.role === "admin",
    numbers: viewer.isMember && showsNumbers,
    /** Who asks to join, with their email address. */
    requests: viewer.isOrganiser,
  };
}

/** One person's share of the estimated fare, for example "₹334", rounded up to whole rupees (REQ-16). */
export function share(fare: number, people: number) {
  return rupees(Math.ceil(fare / people));
}

export function rupees(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

const wrongSeats = `Choose ${minSeats} to ${maxSeats} seats, including yours.`;
const tooSoon = `That’s too soon for others to join. Choose a time more than ${timeBeforeDeparture} from now.`;
const wrongFare = `Enter a whole amount from ${rupees(minFareRupees)} to ${rupees(maxFareRupees)}, or leave it empty.`;

/** What a student enters to create a group. "now" is the clock of the server. */
export function groupInput(now: Date) {
  const { departure, ...trip } = tripFields(now);
  return z
    .object(
      {
        ...trip,
        // Otherwise the group would close at once.
        departure: departure.refine((departsAt) => closingTime(departsAt) > now, tooSoon),
        seats: z.int(wrongSeats).min(minSeats, wrongSeats).max(maxSeats, wrongSeats),
        fare: z.int(wrongFare).min(minFareRupees, wrongFare).max(maxFareRupees, wrongFare).nullish(),
        /** If nothing is chosen, the group is open. */
        joining: z.enum(joiningTypes, "Choose who can join.").optional(),
        /** How many waiting requests the student knows that they give up for this group (REQ-5). */
        requestsToWithdraw: z.int().min(0).optional(),
      },
      "Tell us about your trip.",
    )
    .transform(toTrip);
}
