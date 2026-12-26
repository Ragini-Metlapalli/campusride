import { cache } from "react";
import { whenNumbersShow, whyLocked } from "@/rules/groups";
import { requireUser } from "@/server/current-user";
import { findGroup } from "@/server/groups";

/** The group that the address names, as the signed-in user may see it. Loaded once, for the title and the page. */
export const loadGroup = cache(async (id: string) => {
  const [user, now] = [await requireUser(), new Date()];
  return { user, now, group: await findGroup(id, user, now) };
});

export type GroupView = NonNullable<Awaited<ReturnType<typeof findGroup>>>;

/** Whether the user is the organiser, and the ride has not left yet. */
export const canManage = ({ requests, hasDeparted }: GroupView) => requests !== null && !hasDeparted;

/** The names of those who wait for an answer. Only the organiser gets them. */
export const waitingIn = ({ requests }: GroupView) =>
  (requests ?? []).filter(({ state }) => state === "waiting").map(({ name }) => name);

/** What the organiser reads if the trip cannot change any more. */
export const whyTripIsLocked = (group: GroupView) => whyLocked({ ...group, waiting: waitingIn(group).length });

/**
 * What the others will see of someone who gets in, and when (REQ-14 and REQ-20). Whoever takes the last seat
 * shows their phone number at once.
 */
export function whatOthersSee({ seatsLeft, joining }: GroupView) {
  const isLast = seatsLeft <= 1;
  if (joining === "open") {
    const number = isLast ? "You’d take the last seat, so they’ll see your phone number right away." : `They’ll see your phone number ${whenNumbersShow}.`;
    return `Others in this ride will see your name. ${number}`;
  }
  return isLast
    ? "This is the last seat, so the others will see your name and phone number as soon as you’re accepted."
    : `Once you’re accepted, the others will see your name. They’ll see your phone number ${whenNumbersShow}.`;
}
