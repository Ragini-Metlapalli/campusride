import Link from "next/link";
import type { ReactNode } from "react";
import { shareOf } from "@/rules/groups";
import { groupPath } from "@/rules/paths";
import { formatTime } from "@/rules/time";
import type { Group } from "@/server/groups";
import { RouteLine } from "./route-line";
import { Seats } from "./seats";

/** One group in a list. The whole card leads to its page. */
export function GroupCard({
  group,
  day,
  reason,
  placeNote,
  isPast = false,
  memberId,
  isAsked = false,
  hasRide = false,
  isOpen = true,
}: {
  group: Group;
  /** Shown with the time, for example "Tomorrow". */
  day: ReactNode;
  /** Why the group is in the list, or how it is doing. */
  reason?: string;
  /** How far the place is from where the student is going. */
  placeNote?: string;
  isPast?: boolean;
  /** The student who is looking, if they are in the group. */
  memberId?: string;
  /** Whether the student who is looking has asked to join. */
  isAsked?: boolean;
  /** Whether the student who is looking has a ride for this journey already, and so cannot get in. */
  hasRide?: boolean;
  isOpen?: boolean;
}) {
  const couldGetIn = !memberId && !hasRide && isOpen && group.members < group.seats;
  const share = group.fare && shareOf(group.fare, group.members, { isMember: memberId !== undefined, couldGetIn });
  return (
    <Link
      href={groupPath(group.id)}
      className={`block rounded-xl border border-line p-4 transition-colors hover:border-ink sm:p-5 ${isPast ? "" : "bg-white"}`}
    >
      <span className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-4 md:grid-cols-[11.5rem_1fr_auto] md:gap-x-6">
        <span>
          <span className="block text-2xl font-bold tracking-tight">{formatTime(group.departsAt)}</span>
          <span className="block text-sm font-medium">{day}</span>
        </span>
        <span className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto">
          <RouteLine trip={group} placeNote={placeNote} />
        </span>
        {!isPast && (
          <span className="grid content-start gap-2">
            <Seats members={group.members} seats={group.seats} whenFull={memberId ? "All set" : "Full"} isOpen={isOpen} />
            {group.joining === "approval" && !memberId && (
              <span className="justify-self-start rounded-md border border-field px-1.5 text-sm font-medium">
                {isAsked ? "Requested" : "Request to join"}
              </span>
            )}
          </span>
        )}
      </span>
      <span className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
        {reason && <span className="font-medium">{reason}</span>}
        <span className="min-w-0 wrap-anywhere text-muted">
          {group.organiserId === memberId ? "Your group" : group.organiser}
          {share && (
            <>
              {" · "}
              {share.before}
              <span className="font-bold text-ink">{share.amount}</span>
              {share.after}
            </>
          )}
        </span>
      </span>
    </Link>
  );
}
