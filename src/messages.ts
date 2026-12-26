import { listOf } from "@/rules/text";

/** Shown when the user did nothing wrong and can only wait. Used by the forms and the API. */
export const serverProblem = "Something went wrong on our side. Please try again in a minute.";

export const signedOut = "You’re signed out. Please sign in and try again.";

export const rideWasCancelled = "This ride was cancelled.";
export const rideHasLeft = "This ride has already left.";
export const markedFields = "Please check the marked fields.";

/** For someone whose ride ends while others wait for an answer. */
export const willBeTold = (names: string[]) => `${listOf(names)} asked to join and will be notified.`;

export const rideNotFound = "We couldn’t find this ride. The link may be out of date.";

/** For someone who gives up a ride that may be booked already. */
export const cancelBookingToo = "If a cab or an auto is already booked, cancel that booking as well.";

export const alreadyRiding = "You already have a ride for this trip.";
/** For a group whose organiser decides. A request does not secure a seat, so it cannot replace one (REQ-8). */
export const leaveFirst = `${alreadyRiding} To send a request here, leave your current ride first.`;

/** For an organiser whose ride is full while someone still waits for an answer. */
export const noSeatForNow = "All seats are taken. If a seat opens up, you can still accept someone.";

/** It can stay on the page after the connection is back, so it says what happened, and not how things are. */
export const noConnection = "We couldn’t connect. Check your internet connection and try again.";

/** For the rows of a list, where there is only room for one line. */
export const inShort: Record<string, string | undefined> = {
  [noConnection]: "Couldn’t connect. Try again.",
  [serverProblem]: "Didn’t work. Try again.",
};
