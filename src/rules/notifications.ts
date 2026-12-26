import { z } from "zod";
import { rupees, type BookingStatus } from "./groups";
import { listOf } from "./text";
import { formatMoment, inSentence, nightOf } from "./time";
import { endsOf, type Trip } from "./trips";

/**
 * What a notification can tell (REQ-17). Three of them say that the reader has a seat: "created" and
 * "joined" by what they did themselves, and "approved" by the organiser. "new_member" tells the others.
 * "left" tells them that someone is gone. If it was the organiser, the one who takes over gets "took_over",
 * and everyone else "organiser_left". "removed" is for the one who had to go, and "closed" for
 * whoever still waited for an answer when the booking started.
 */
export const notificationKinds = [
  "asked",
  "created",
  "joined",
  "approved",
  "rejected",
  "new_member",
  "left",
  "took_over",
  "organiser_left",
  "cancelled",
  "removed",
  "changed",
  "booking",
  "booked",
  "booking_stopped",
  "closed",
] as const;

type Notification = {
  kind: (typeof notificationKinds)[number];
  /**
   * Who asked, joined, or left, the organiser who answered or cancelled, or for "organiser_left" whoever took
   * over. Nothing if it is only about the reader, or if the reader may not see the name any more (REQ-20).
   */
  person: string | null;
  /** Whether the booking has to be confirmed again, because the organiser has left. */
  bookingReopened: boolean;
  /** Whether the reader is in the group now. A notification stays in the list after they have left. */
  isIn: boolean;
  /** Whether the reader is the organiser now. */
  isOrganiser: boolean;
  group: Pick<Trip, "direction" | "place" | "departsAt"> & { seats: number; fare: number | null; booking: BookingStatus };
  /** The organisers of the other groups that the reader had asked, if those requests ended with it (REQ-8). */
  withdrawnFrom: string[];
};

/** Puts a notification into words. Only what happened is saved, so the words always fit the day on which they are read. */
export function wordsFor({ kind, person, bookingReopened, isIn, isOrganiser, group, withdrawnFrom }: Notification, now: Date) {
  const who = person ?? "Someone";
  // Without a name, it only says what happened. Whoever has left does not read the names any more (REQ-20).
  const by = (named: string, unnamed: string) => (person ? `${person} ${named}` : unnamed);
  const title = {
    asked: `${who} asked to join your ride`,
    created: "You created a ride",
    joined: isIn ? "You’re in!" : "You joined this ride",
    approved: `${by("accepted your request", "Your request was accepted")}${isIn ? ". You’re in!" : ""}`,
    rejected: by("declined your request", "Your request was declined"),
    new_member: `${who} joined your ride`,
    left: `${who} is no longer in your ride`,
    took_over: `${who} left, and you ${isOrganiser ? "manage this ride now" : "took over this ride"}`,
    organiser_left: `Someone left, and ${person ?? "someone else"} took over this ride`,
    cancelled: by("cancelled this ride", "This ride was cancelled"),
    removed: by("removed you from this ride", "You were removed from this ride"),
    changed: by("changed the seats or the fare", "The seats or the fare changed"),
    booking: by("started booking the ride", "Booking has started"),
    booked: by("marked the ride as booked", "This ride was marked as booked"),
    booking_stopped: by("marked the ride as not booked", "This ride was marked as not booked"),
    closed: "Booking has started, so your request was closed",
  }[kind];

  const text = [`Ride to ${endsOf(group).to}, ${inSentence(formatMoment(group.departsAt, now))}.`];
  const night = nightOf(group.departsAt);
  if (night && group.departsAt > now) text.push(`That’s late on ${night} night.`);
  if (kind === "changed" && isIn) {
    const fare = group.fare ? `, and the total fare is about ${rupees(group.fare)}` : "";
    text.push(`It now has ${group.seats} seats${fare}.`);
  }
  // Only as long as there is still something to do about it.
  if (bookingReopened && isIn && group.booking === "booking" && group.departsAt > now) {
    text.push(
      isOrganiser
        ? "It was already booked. Check that the booking is still valid, then update the booking status."
        : "It was already booked, and the booking has to be confirmed again.",
    );
  }
  const needsAnother = kind === "rejected" || kind === "cancelled" || kind === "removed" || kind === "closed";
  if (needsAnother && group.departsAt > now) text.push("Try another ride, or create your own.");
  if (withdrawnFrom.length > 0) {
    const [requests, were] = withdrawnFrom.length === 1 ? ["request", "was"] : ["requests", "were"];
    text.push(`${isIn ? "You have a seat now, so your" : "When you got this seat, your"} ${requests} to ${listOf(withdrawnFrom)} ${were} cancelled.`);
  }
  return { title, text: text.join(" ") };
}

/** Which notifications someone has seen. The limit only keeps a made-up list from slowing the database down. */
export const seenInput = z.object({ ids: z.array(z.int().positive()).max(1000) });
