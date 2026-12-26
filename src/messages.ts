/** Shown when the user did nothing wrong and can only wait. Used by the forms and the API. */
export const serverProblem = "Something went wrong on our side. Please try again in a minute.";

export const signedOut = "You’re signed out. Please sign in and try again.";

export const alreadyRiding = "You already have a ride for this trip.";

/** For an organiser whose cab is full while someone still waits for an answer. */
export const noSeatForNow = "Your cab is full. If a seat opens up, you can still accept someone.";

/** It can stay on the page after the connection is back, so it says what happened, and not how things are. */
export const noConnection = "We couldn’t connect. Check your internet connection and try again.";

/** For the rows of a list, where there is only room for one line. */
export const inShort: Record<string, string | undefined> = {
  [noConnection]: "Couldn’t connect. Try again.",
  [serverProblem]: "Didn’t work. Try again.",
};
