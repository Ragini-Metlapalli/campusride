import { z } from "zod";
import { settings } from "@/settings";
import { hour } from "./time";
import { toTrip, tripFields } from "./trips";

const { minSeats, maxSeats, minFareRupees, maxFareRupees, closesHoursBeforeDeparture, contactHoursAfterDeparture } =
  settings.group;

/** How students get into a group: at once, or only when the organiser says yes. It is never changed later (REQ-5). */
export const joiningTypes = ["open", "approval"] as const;

/** Whether a group still takes place. "disabled" is for an administrator who stops one (REQ-19). */
export const groupStatuses = ["active", "cancelled", "disabled"] as const;

/** How far the organiser is with the booking. They book outside of this app (REQ-13). */
export const bookingStatuses = ["not_booked", "booking", "booked"] as const;
export type BookingStatus = (typeof bookingStatuses)[number];
/** The second label of a group, next to its seats (DEC-7). It does not say what is booked, because it can be a cab or an auto. */
export const bookingLabels: Record<BookingStatus, string> = {
  not_booked: "Not booked yet",
  booking: "Booking in progress",
  booked: "Booked",
};

/** How someone stopped being a member before departure. "cancelled" means that the whole group ended. */
export const waysOut = ["left", "removed", "cancelled"] as const;

/** Whether a group could have this ID. An address can hold anything, even characters that the database refuses. */
export function isGroupId(text: string) {
  return /^[a-z0-9-]{1,50}$/.test(text);
}

/** How long before its departure a group closes, for the middle of a sentence. */
export const timeBeforeDeparture = closesHoursBeforeDeparture === 1 ? "an hour" : `${closesHoursBeforeDeparture} hours`;

/** When the people in a ride can call or message each other (REQ-14), for the end of a sentence. */
export const whenNumbersShow = `${timeBeforeDeparture} before departure, or earlier if the ride fills up or booking starts`;

/** When a group stops accepting people (REQ-12). */
export function closingTime(departsAt: Date) {
  return new Date(departsAt.getTime() - closesHoursBeforeDeparture * hour);
}

/**
 * Where a group stands at a given moment. What the clock and the seats decide is worked out whenever it is
 * needed, so it can never be out of date (DEC-20). Only what the organiser decides is saved.
 */
export function groupState(
  {
    status,
    booking,
    departsAt,
    seats,
    members,
  }: { status: (typeof groupStatuses)[number]; booking: BookingStatus; departsAt: Date; seats: number; members: number },
  now: Date,
) {
  const isActive = status === "active";
  const isBooking = booking !== "not_booked";
  const isFull = members >= seats;
  const hasClosed = now >= closingTime(departsAt);
  const hasDeparted = now >= departsAt;
  const contactEnds = new Date(departsAt.getTime() + contactHoursAfterDeparture * hour);
  return {
    isActive,
    /** Whether the organiser has started to book, or has booked. That closes the group. */
    isBooking,
    seatsLeft: seats - members,
    isFull,
    hasClosed,
    hasDeparted,
    /** Whether a student can still join (REQ-6). */
    isAccepting: isActive && !isBooking && !isFull && !hasClosed,
    /** Whether the members can see each other's phone numbers (REQ-14). */
    showsNumbers: isActive && (isFull || isBooking || hasClosed) && now < contactEnds,
  };
}

/** Why the date, the time, and the places of a group cannot change any more (REQ-11). Nothing if they still can. */
export function whyLocked({ hasClosed, members, waiting }: { hasClosed: boolean; members: number; waiting: number }) {
  let reason: string | undefined;
  if (waiting > 0) reason = "Someone has asked to join";
  if (members > 1) reason = "Others have joined";
  if (hasClosed) reason = `You leave in less than ${timeBeforeDeparture}`;
  return reason && `${reason}, so the time and places can’t be changed.`;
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

/**
 * What a ride costs the person who is looking, in the pieces of a sentence such as "Your share: about ₹334"
 * (REQ-16). Someone who could still get in is counted as if they were in already. Everyone else reads
 * what the members pay.
 */
export function shareOf(fare: number, members: number, { isMember, couldGetIn }: { isMember: boolean; couldGetIn: boolean }) {
  const people = members + (couldGetIn ? 1 : 0);
  const isYours = isMember || couldGetIn;
  return {
    people,
    before: isYours ? "Your share: about " : "About ",
    amount: rupees(Math.ceil(fare / people)),
    after: isYours || people === 1 ? "" : " each",
  };
}

export function rupees(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

const wrongSeats = `Choose ${minSeats} to ${maxSeats} seats, including yours.`;
const tooSoon = `That’s too soon for others to join. Choose a time more than ${timeBeforeDeparture} from now.`;
const wrongFare = `Enter a whole amount from ${rupees(minFareRupees)} to ${rupees(maxFareRupees)}, or leave it empty.`;

/** What leaving does to a group: only a seat opens up, someone else takes over, or it ends. In this order, it means more. */
const outcomes = ["seat", "handover", "cancel"] as const;

/** What a student has read before they leave: how far the booking is, and what leaving does (REQ-10). */
const termsInput = z.object({ booking: z.enum(bookingStatuses), outcome: z.enum(outcomes) });
export type LeavingTerms = z.infer<typeof termsInput>;

export function leavingTerms(group: { booking: BookingStatus; members: number; organiserId: string }, studentId: string): LeavingTerms {
  let outcome: LeavingTerms["outcome"] = group.organiserId === studentId ? "handover" : "seat";
  if (group.members === 1) outcome = "cancel";
  return { booking: group.booking, outcome };
}

/** Whether leaving means more by now than what the student has read. Then they have to be asked again. */
export const meansMore = (now: LeavingTerms, seen: LeavingTerms) =>
  (now.booking !== "not_booked" && seen.booking === "not_booked") || outcomes.indexOf(now.outcome) > outcomes.indexOf(seen.outcome);

/**
 * The groups that a student has agreed to leave for another one, with what they have read about the booking of
 * each (REQ-9). There can be several, but never many. The limit keeps a made-up list from locking every group.
 */
const leavingInput = z.array(z.object({ id: z.string().max(50), seen: termsInput })).max(20);
export type Leaving = z.infer<typeof leavingInput>;

/** What someone sends along to join or to ask. "details" is what the page has shown them, see detailsOf. */
export const enterInput = z.object({ details: z.string().max(100).optional(), leaving: leavingInput.optional() });

/** What an organiser enters, for a new group and for a change. "now" is the clock of the server. */
function groupFields(now: Date) {
  const { departure, ...trip } = tripFields(now);
  return {
    ...trip,
    // Otherwise the group would close at once.
    departure: departure.refine((departsAt) => closingTime(departsAt) > now, tooSoon),
    seats: z.int(wrongSeats).min(minSeats, wrongSeats).max(maxSeats, wrongSeats),
    fare: z.int(wrongFare).min(minFareRupees, wrongFare).max(maxFareRupees, wrongFare).nullish(),
  };
}

/** What a student enters to create a group. */
export function groupInput(now: Date) {
  return z
    .object(
      {
        ...groupFields(now),
        /** If nothing is chosen, the group is open. */
        joining: z.enum(joiningTypes, "Choose who can join.").optional(),
        /** How many waiting requests the student knows that they give up for this group (REQ-5). */
        requestsToWithdraw: z.int().min(0).optional(),
        leaving: leavingInput.optional(),
      },
      "Tell us about your trip.",
    )
    .transform(toTrip);
}

/**
 * What an organiser changes (REQ-11). Only what has changed is sent, so that an old page does not bring back
 * old values, and so that the seats can still change when it is too late for another time.
 */
export function changeInput(now: Date) {
  const { place, campusPoint, departure, seats, fare } = groupFields(now);
  return z.object({ place, campusPoint, departure, seats, fare }).partial();
}

export type GroupChanges = z.infer<ReturnType<typeof changeInput>>;

/** The IDs of the people whose names the organiser has read before cancelling. */
export const cancelInput = z.object({ others: z.array(z.string().max(100)).max(maxSeats) });

export const bookingInput = z.object({ booking: z.enum(bookingStatuses, "Choose a booking status.") });

export const leaveInput = z.object({ seen: termsInput });

/** Whom the organiser removes. */
export const removeInput = z.object({ member: z.string("Choose who you want to remove.").regex(/^[\w-]{1,100}$/, "Choose who you want to remove.") });
