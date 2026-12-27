import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Foldable } from "@/components/foldable";
import { FormCard } from "@/components/form-card";
import { GroupCard } from "@/components/group-card";
import { KeepFresh } from "@/components/keep-fresh";
import { PageMessage } from "@/components/page-message";
import { TripSearch } from "@/components/trip-search";
import { YourGroups } from "@/components/your-groups";
import { closingTime, timeBeforeDeparture } from "@/rules/groups";
import { NEW_GROUP_PATH } from "@/rules/paths";
import { problemsOf } from "@/rules/problems";
import { formatMoment } from "@/rules/time";
import { draftOf, editPath, readTrip, withTrip } from "@/rules/trip-address";
import { dayOfResult, daysToChoose, endsOf, reasonsFor, searchPeriod, tripInput, type Trip } from "@/rules/trips";
import { requireUser } from "@/server/current-user";
import { searchGroups } from "@/server/groups";
import { settings } from "@/settings";

/** What the address asks for: the results for "wanted", or else the form, with what is wrong with the trip. */
function readSearch(params: Awaited<PageProps<"/search">["searchParams"]>, now: Date) {
  const draft = readTrip(params);
  // Results stay when the time of the search comes, for as long as there can be any. Otherwise, the page
  // would turn into the form under the eyes of whoever is looking at them.
  const { from: earliest } = searchPeriod(now);
  const wanted = "change" in params ? undefined : tripInput(now, earliest).safeParse(draft).data;
  const { error } = tripInput(now).safeParse(draft);
  return { wanted, problems: error && "date" in params ? problemsOf(error) : undefined };
}

// The title of the results says where to, so that a screen reader announces them, and a history shows them apart.
export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const { wanted } = readSearch(await searchParams, new Date());
  return { title: wanted ? `Rides to ${endsOf(wanted).to}` : "Find a ride" };
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const user = await requireUser();
  const params = await searchParams;
  const now = new Date();
  const dates = daysToChoose(now);

  const { wanted, problems } = readSearch(params, now);
  if (!wanted) {
    return (
      <div className="mx-auto max-w-xl py-8 sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight">Where are you going?</h1>
        <p className="mt-2 mb-6 text-muted">Find students heading the same way, and share the ride.</p>
        <FormCard>
          <TripSearch
            key={user.id + JSON.stringify(params)}
            userId={user.id}
            firstProblems={problems}
            dates={dates}
            now={now.getTime()}
          />
        </FormCard>
      </div>
    );
  }

  const { close, other, yours } = await searchGroups(user.id, wanted, now);
  const { from, to } = endsOf(wanted);
  const isInTime = now < closingTime(wanted.departsAt);

  const startOwn = isInTime && (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-field p-5">
      <p>
        <span className="block font-semibold">{close.length + other.length > 1 ? "None of these work for you?" : "Need another time?"}</span>
        <span className="text-muted">Create your own, and others can join you.</span>
      </p>
      <Link href={withTrip(NEW_GROUP_PATH, draftOf(wanted))} className={buttonStyles.quiet}>
        Create a ride
      </Link>
    </div>
  );
  return (
    <div className="mx-auto max-w-3xl py-6 sm:py-10">
      <KeepFresh />
      <Foldable
        key={JSON.stringify(params)}
        summary={
          <>
            <span className="block font-semibold wrap-anywhere">
              {from} → {to}
            </span>
            <span className="block text-sm text-muted">
              {formatMoment(wanted.departsAt, now)}
            </span>
          </>
        }
      >
        <TripSearch isAboveResults userId={user.id} dates={dates} now={now.getTime()} />
      </Foldable>

      <div className="mt-4 empty:hidden">
        <YourGroups groups={yours} now={now} />
      </div>

      {/* Someone who already has a ride can switch to another group, or to one of their own (REQ-9). */}
      {close.length + other.length === 0 && yours.length > 0 ? (
        <>
          <h1 className="mt-8 text-muted">No other rides are going your way right now.</h1>
          {startOwn}
        </>
      ) : close.length + other.length === 0 ? (
        <NoGroups wanted={wanted} now={now} />
      ) : (
        <>
          <h1 className="mt-8 text-2xl font-bold tracking-tight">
            {close.length + other.length === 1 ? "1 ride" : `${close.length + other.length} rides`} going your way
          </h1>
          <Results title="Close to your time" groups={close} wanted={wanted} now={now}>
            {yours.length > 0 ? "No other rides" : "Nothing"} within {settings.search.closeMatchHours} hours of your time yet.
          </Results>
          <Results title="Other times" groups={other} wanted={wanted} now={now} />
          {startOwn}
        </>
      )}
    </div>
  );
}

/** What someone can do when nothing fits: create a ride, as long as others could still join it. */
function NoGroups({ wanted, now }: { wanted: Trip; now: Date }) {
  const trip = draftOf(wanted);
  if (now >= closingTime(wanted.departsAt)) {
    return (
      <PageMessage
        title="No open rides for this trip"
        action={
          <Link href={editPath(trip)} className={buttonStyles.primary}>
            Choose a later time
          </Link>
        }
      >
        {now >= wanted.departsAt
          ? "That time has already passed."
          : `You leave in less than ${timeBeforeDeparture}, which is too soon for others to join.`}
      </PageMessage>
    );
  }
  return (
    <PageMessage
      title="No open rides for this trip yet"
      action={
        <Link href={withTrip(NEW_GROUP_PATH, trip)} className={buttonStyles.primary}>
          Create a ride
        </Link>
      }
    >
      Create one, and students going your way can join you.
    </PageMessage>
  );
}

/** One part of the results. The children are shown instead if there are none. */
function Results({
  title,
  groups,
  wanted,
  now,
  children,
}: {
  title: string;
  groups: Awaited<ReturnType<typeof searchGroups>>["close"];
  wanted: Trip;
  now: Date;
  children?: ReactNode;
}) {
  if (groups.length === 0) return children && <p className="mt-4 text-muted">{children}</p>;
  return (
    <section>
      <h2 className="mt-6 mb-3 font-semibold text-muted">{title}</h2>
      <ul className="grid gap-3">
        {groups.map((group) => {
          const { time, place } = reasonsFor(group, wanted);
          const { text: day, isOtherDay } = dayOfResult(group.departsAt, wanted.departsAt, now);
          return (
            <li key={group.id}>
              <GroupCard
                group={group}
                day={isOtherDay ? <span className="inline-block rounded-md bg-cab px-1.5 py-0.5 font-bold">{day}</span> : day}
                reason={time}
                placeNote={place}
                isAsked={group.isAsked}
                hasRide={group.hasRide}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
