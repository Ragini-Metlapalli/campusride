import Link from "next/link";
import type { ReactNode } from "react";
import { share } from "@/rules/groups";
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
  /** The student who is looking, if they are in the group. Otherwise the share counts them in as well. */
  memberId?: string;
  isOpen?: boolean;
}) {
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
        {!isPast && <Seats members={group.members} seats={group.seats} whenFull={memberId ? "All set" : "Full"} isOpen={isOpen} />}
      </span>
      <span className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
        {reason && <span className="font-medium">{reason}</span>}
        <span className="min-w-0 wrap-anywhere text-muted">
          {group.organiserId === memberId ? "Your group" : group.organiser}
          {group.fare && (
            <>
              {" · "}Your share: about{" "}
              <span className="font-bold text-ink">{share(group.fare, group.members + (memberId ? 0 : 1))}</span>
            </>
          )}
        </span>
      </span>
    </Link>
  );
}
