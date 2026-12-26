import { closingTime } from "./groups";

/**
 * What can become of a request to join a group (REQ-7). It starts as "waiting" and changes only once.
 * "closed" is for the requests that end because the organiser starts to book, or because the group ends.
 */
export const requestStatuses = ["waiting", "approved", "rejected", "withdrawn", "closed"] as const;
export type RequestStatus = (typeof requestStatuses)[number];

/** Whether a request could have this ID. An address can hold anything. */
export function isRequestId(text: string) {
  return /^\d{1,15}$/.test(text);
}

/**
 * Where a request stands at a given moment, and when it ends at the latest. That its time has run out
 * is never saved. It is worked out from the departure of the group whenever it is needed (DEC-20).
 */
export function requestState({ status, departsAt }: { status: RequestStatus; departsAt: Date }, now: Date) {
  const endsAt = closingTime(departsAt);
  return { state: status === "waiting" && now >= endsAt ? ("expired" as const) : status, endsAt };
}
