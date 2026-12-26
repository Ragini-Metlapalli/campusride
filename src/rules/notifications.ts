import { z } from "zod";
import { formatMoment, inSentence, nightOf } from "./time";
import { endsOf, type Trip } from "./trips";

/**
 * What a notification can tell (REQ-17). Three of them say that the reader has a seat: "created" and
 * "joined" by what they did themselves, and "approved" by the organiser. "new_member" tells the others.
 */
export const notificationKinds = ["asked", "created", "joined", "approved", "rejected", "new_member"] as const;

type Notification = {
  kind: (typeof notificationKinds)[number];
  /** Who asked or joined, or the organiser who said yes or no. Nothing if it is only about the reader. */
  person: string | null;
  group: Pick<Trip, "direction" | "place" | "departsAt">;
  /** The organisers of the other groups that the reader had asked, if those requests ended with it (REQ-8). */
  withdrawnFrom: string[];
};

const listFormat = new Intl.ListFormat("en-IN");

/** Puts a notification into words. Only what happened is saved, so the words always fit the day on which they are read. */
export function wordsFor({ kind, person, group, withdrawnFrom }: Notification, now: Date) {
  const who = person ?? "Someone";
  const title = {
    asked: `${who} wants to join your cab`,
    created: "Your group is ready",
    joined: "You’re in!",
    approved: `${who} accepted your request. You’re in!`,
    rejected: `${who} declined your request`,
    new_member: `${who} joined your cab`,
  }[kind];

  const text = [`Cab to ${endsOf(group).to}, ${inSentence(formatMoment(group.departsAt, now))}.`];
  const night = nightOf(group.departsAt);
  if (night && group.departsAt > now) text.push(`That’s late on ${night} night.`);
  if (kind === "rejected") text.push("Try another group, or start your own.");
  if (withdrawnFrom.length > 0) {
    const requests = withdrawnFrom.length === 1 ? "request" : "requests";
    text.push(`You have a seat now, so we cancelled your ${requests} to ${listFormat.format(new Set(withdrawnFrom))}.`);
  }
  return { title, text: text.join(" ") };
}

/** Which notifications someone has seen. The limit only keeps a made-up list from slowing the database down. */
export const seenInput = z.object({ ids: z.array(z.int().positive()).max(1000) });
