import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { GroupCard } from "@/components/group-card";
import { KeepFresh } from "@/components/keep-fresh";
import { PageMessage } from "@/components/page-message";
import { bookingLabels, groupState } from "@/rules/groups";
import { SEARCH_PATH } from "@/rules/paths";
import { formatDate, formatDay, formatMoment, inSentence, nightOf } from "@/rules/time";
import { requireUser } from "@/server/current-user";
import { findAskedGroups, findTrips } from "@/server/groups";

export const metadata: Metadata = { title: "My trips" };

export default async function TripsPage() {
  const user = await requireUser();
  const now = new Date();
  const [{ upcoming: groups, ended, past }, asked] = await Promise.all([findTrips(user.id, now), findAskedGroups(user.id, now)]);
  // "endsAt" is when a request ends. It is only there for groups that the student has asked. "how" is how they
  // have lost a ride.
  const upcoming = [
    ...groups.map((group) => ({ group, endsAt: undefined, how: undefined })),
    ...asked.map(({ endsAt, ...group }) => ({ group, endsAt, how: undefined })),
    ...ended.map(({ how, ...group }) => ({ group, endsAt: undefined, how })),
  ].sort((a, b) => a.group.departsAt.getTime() - b.group.departsAt.getTime());
  const isWaiting = asked.some(({ state }) => state === "waiting");

  if (upcoming.length + past.length === 0) {
    return (
      <>
        <KeepFresh />
        <PageMessage title="No trips yet" action={<FindRide />}>
          Find a ride going your way. It will show up here.
        </PageMessage>
      </>
    );
  }
  return (
    <div className="mx-auto max-w-3xl py-8 sm:py-10">
      <KeepFresh />
      <h1 className="text-3xl font-bold tracking-tight">My trips</h1>
      <h2 className="mt-6 mb-3 font-semibold text-muted">Coming up</h2>
      {upcoming.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-field p-5">
          <p>Nothing planned right now.</p>
          <FindRide />
        </div>
      )}
      <ul className="grid gap-3">
        {upcoming.map(({ group, endsAt, how }) => {
          const { hasClosed, isAccepting, isBooking } = groupState(group, now);
          if (how) {
            return (
              <li key={group.id}>
                <GroupCard
                  group={group}
                  day={<Day at={group.departsAt} now={now} />}
                  memberId={user.id}
                  ending={how === "removed" ? "Removed" : "Cancelled"}
                />
              </li>
            );
          }
          let reason = isBooking ? bookingLabels[group.booking] : undefined;
          if (hasClosed) reason = reason ? `${reason} · Leaving soon` : "Leaving soon";
          if (endsAt) reason = hasClosed ? "Request expired" : `Waiting for a reply until ${inSentence(formatMoment(endsAt, now))}`;
          return (
            <li key={group.id}>
              <GroupCard
                group={group}
                day={<Day at={group.departsAt} now={now} />}
                reason={reason}
                memberId={endsAt ? undefined : user.id}
                isAsked={endsAt !== undefined}
                isExpired={endsAt !== undefined && hasClosed}
                isOpen={isAccepting || group.members >= group.seats}
              />
            </li>
          );
        })}
      </ul>
      {isWaiting && (
        <p className="mt-3 text-sm text-muted">
          While you wait, you can also send other requests, or join a ride right away. Once you have a seat, your other requests for
          that trip will be cancelled.
        </p>
      )}
      {past.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 font-semibold text-muted">Past trips</h2>
          <ul className="grid gap-3">
            {past.map((group) => (
              <li key={group.id}>
                <GroupCard group={group} day={formatDate(group.departsAt)} isPast memberId={user.id} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** People easily take a ride after midnight for the wrong night, so it says which one is meant. */
function Day({ at, now }: { at: Date; now: Date }) {
  const night = nightOf(at);
  return (
    <>
      {formatDay(at, now)}
      {night && <span className="block font-normal text-muted">Late on {night} night</span>}
    </>
  );
}

function FindRide() {
  return (
    <Link href={SEARCH_PATH} className={buttonStyles.primary}>
      Find a ride
    </Link>
  );
}
