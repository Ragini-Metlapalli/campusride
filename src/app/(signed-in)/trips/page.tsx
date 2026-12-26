import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { GroupCard } from "@/components/group-card";
import { KeepFresh } from "@/components/keep-fresh";
import { PageMessage } from "@/components/page-message";
import { groupState } from "@/rules/groups";
import { SEARCH_PATH } from "@/rules/paths";
import { formatDate, formatDay, nightOf } from "@/rules/time";
import { requireUser } from "@/server/current-user";
import { findTrips } from "@/server/groups";

export const metadata: Metadata = { title: "My trips" };

export default async function TripsPage() {
  const user = await requireUser();
  const now = new Date();
  const { upcoming, past } = await findTrips(user.id, now);

  if (upcoming.length + past.length === 0) {
    return (
      <>
        <KeepFresh />
        <PageMessage title="No trips yet" action={<FindRide />}>
          Find a group going your way. It will show up here.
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
        {upcoming.map((group) => {
          const { hasClosed } = groupState(group, now);
          return (
            <li key={group.id}>
              <GroupCard
                group={group}
                day={<Day at={group.departsAt} now={now} />}
                reason={hasClosed ? "Leaving soon" : undefined}
                memberId={user.id}
                isOpen={!hasClosed}
              />
            </li>
          );
        })}
      </ul>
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

/** People easily take a cab after midnight for the wrong night, so it says which one is meant. */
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
