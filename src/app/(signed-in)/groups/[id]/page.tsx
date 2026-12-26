import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";
import { buttonStyles } from "@/components/button-styles";
import { GroupCard } from "@/components/group-card";
import { ChatIcon } from "@/components/icons";
import { JoinButton } from "@/components/join-button";
import { KeepFresh } from "@/components/keep-fresh";
import { PinMap } from "@/components/pin-map";
import { RouteLine } from "@/components/route-line";
import { Seats } from "@/components/seats";
import { YourGroups } from "@/components/your-groups";
import { env } from "@/env";
import { rupees, share, timeBeforeDeparture } from "@/rules/groups";
import { groupPath, SEARCH_PATH } from "@/rules/paths";
import { formatDay, formatLongDay, formatTime, nightOf } from "@/rules/time";
import { draftOf, withTrip } from "@/rules/trip-address";
import { endsOf } from "@/rules/trips";
import { chatLink, shareLink } from "@/rules/whatsapp";
import { requireUser } from "@/server/current-user";
import { findGroup, searchGroups } from "@/server/groups";

/** Loaded once, for the title and for the page. */
const loadGroup = cache(async (id: string) => {
  const [user, now] = [await requireUser(), new Date()];
  return { user, now, group: await findGroup(id, user, now) };
});

type GroupView = NonNullable<Awaited<ReturnType<typeof findGroup>>>;

export async function generateMetadata({ params }: PageProps<"/groups/[id]">): Promise<Metadata> {
  const { group } = await loadGroup((await params).id);
  return { title: group ? `Cab to ${endsOf(group).to}` : "Page not found" };
}

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { user, now, group } = await loadGroup((await params).id);
  if (!group) notFound();

  const pickup = group.direction === "from_campus" ? group.campusPoint : group.place;
  const night = nightOf(group.departsAt);
  const needsAnother = !group.isMember && !group.isAccepting && group.yourGroups.length === 0;
  return (
    <div className="mx-auto grid max-w-4xl gap-4 py-6 sm:py-10">
      <KeepFresh />
      <h1 className="text-2xl font-bold tracking-tight text-balance wrap-anywhere sm:text-3xl">Cab to {endsOf(group).to}</h1>
      <div className="grid items-start gap-4 md:grid-cols-[1fr_20rem]">
        <Card>
          <p className="mb-5">
            <span className="mr-2 text-3xl font-bold tracking-tight">{formatTime(group.departsAt)}</span>{" "}
            <span className="inline-block font-medium">{formatLongDay(group.departsAt, now)}</span>
            {night && <span className="block text-sm text-muted">That’s late on {night} night.</span>}
          </p>
          <RouteLine trip={group} />
          <div className="mt-5 flex flex-wrap gap-x-8 gap-y-4 border-t border-line pt-5">
            <Seats
              members={group.members}
              seats={group.seats}
              isOpen={group.isAccepting}
              whenFull={group.isMember ? "All set" : "Full"}
            />
            {group.fare && <Fare group={group} fare={group.fare} />}
          </div>
        </Card>
        {/* After joining, this is what a screen reader reads out. */}
        <div aria-live="polite">
          <NextStep group={group} now={now} />
        </div>
      </div>

      {/* Whoever is too late wants to see the alternatives first, and not who else is in. */}
      {needsAnother && <OtherGroups group={group} studentId={user.id} now={now} />}
      <div className="grid items-start gap-4 md:grid-cols-[1fr_20rem]">
        <div className="grid gap-4">
          <People group={group} />
          <Card title="Pickup point">
            <PinMap pin={pickup} label={`Map with the pickup point at ${endsOf(group).from}`} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      {title && <h2 className="mb-3 font-bold">{title}</h2>}
      {children}
    </section>
  );
}

/** What this user can do here: join, share, or see why neither is possible. */
function NextStep({ group, now }: { group: GroupView; now: Date }) {
  if (group.isMember) return <MemberStep group={group} />;
  if (group.yourGroups.length > 0) return <YourGroups groups={group.yourGroups} now={now} />;
  return (
    <Card title={whyClosed(group)?.title}>
      <JoinButton groupId={group.id} isAccepting={group.isAccepting} />
      <p className="empty:hidden">{whyClosed(group)?.text}</p>
      {group.isAccepting && (
        <p className="mt-3 text-sm text-muted">
          {group.seatsLeft === 1
            ? "You’d fill the last seat, so you and the others see each other’s names and numbers right away."
            : `The others see your name right away. Your number stays private until the cab is full, or ${timeBeforeDeparture} before you leave.`}
        </p>
      )}
      {group.isAccepting && (
        <div className="mt-4 border-t border-line pt-4">
          <ShareButton group={group} style={buttonStyles.quiet} />
        </div>
      )}
    </Card>
  );
}

function ShareButton({ group, style }: { group: GroupView; style: string }) {
  return (
    <a
      href={shareLink(group, new URL(groupPath(group.id), env.BETTER_AUTH_URL).href)}
      target="_blank"
      rel="noopener noreferrer"
      className={`${style} w-full gap-2`}
    >
      <ChatIcon /> Share on WhatsApp
    </a>
  );
}

/** Nothing as long as students can join. */
function whyClosed({ hasDeparted, isFull, hasClosed, seats }: GroupView) {
  if (hasDeparted) return { title: "This cab has left", text: "Let’s find you another." };
  if (isFull) return { title: "This one’s full", text: `All ${seats} seats are taken. Let’s find you another.` };
  if (hasClosed) return { title: "Too late for this one", text: `It leaves in less than ${timeBeforeDeparture}. Let’s find you another.` };
}

function MemberStep({ group }: { group: GroupView }) {
  if (group.showsNumbers && group.hasDeparted) {
    return <Card title="Have a good trip!">{group.members > 1 && "You can still reach the others here."}</Card>;
  }
  if (group.hasDeparted) return <Card title="That was your ride">Hope you had a good trip!</Card>;
  if (!group.isAccepting) {
    if (group.members === 1) {
      return <Card title="Nobody else joined this time">Your group is closed now, because you leave in less than {timeBeforeDeparture}.</Card>;
    }
    return (
      <Card title="You’re all set!">
        {group.isFull ? `All ${group.seats} seats are taken.` : "It’s almost time to go."} Say hi, and agree on where to meet.
      </Card>
    );
  }
  return (
    <Card title={group.members === 1 ? "Your group is ready" : "You’re in!"}>
      <p className="mb-4 text-muted">
        {group.members === 1 ? "Share it, so that others can hop in." : "Know someone going the same way? There’s room for more."}
      </p>
      <ShareButton group={group} style={buttonStyles.primary} />
    </Card>
  );
}

/** What the ride costs the person who is looking. The organiser typed the fare, so it is only an estimate. */
function Fare({ group, fare }: { group: GroupView; fare: number }) {
  const { isMember, isAccepting } = group;
  const people = group.members + (isAccepting && !isMember ? 1 : 0);
  const isAlone = people === 1;
  const amount = share(fare, people);
  const split = isAlone ? "" : `, split between ${people}${isAccepting && !isMember ? " with you" : ""}`;
  return (
    <p>
      <span className="block font-bold">
        {isMember || isAccepting ? `Your share: about ${amount}` : `About ${amount}${isAlone ? "" : " each"}`}
      </span>
      <span className="text-sm text-muted">
        Estimate: {rupees(fare)} for the cab{split}.{isAlone && isAccepting && " It gets cheaper with everyone who joins."}
      </span>
    </p>
  );
}

function People({ group }: { group: GroupView }) {
  if (!group.people) {
    return (
      <Card title="Who’s in">
        <p>
          Organised by <span className="font-semibold wrap-anywhere">{group.organiser}</span>
          {group.members > 1 ? `, with ${group.members - 1} more.` : "."}
        </p>
        {group.isAccepting && <p className="mt-1 text-muted">Join to see everyone in the group.</p>}
      </Card>
    );
  }
  const others = group.people.filter(({ isYou }) => !isYou);
  return (
    <Card title="Who’s in">
      <ul className="divide-y divide-line">
        {group.people.map(({ name, isYou, isOrganiser, phone }, index) => (
          <li key={index} className="flex items-center gap-x-3 py-3 first:pt-0 last:pb-0">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cab font-bold">
              {/* A letter can be longer than one character, for example in some Indian scripts. */}
              {[...name][0]}
            </span>
            <span className="min-w-0 grow">
              <span className="block font-semibold wrap-anywhere">
                {name}
                {isYou && " (you)"}
              </span>
              <span className="block text-sm text-muted">{[isOrganiser && "Organiser", phone].filter(Boolean).join(" · ")}</span>
            </span>
            {phone && !isYou && (
              <a href={chatLink(phone)} target="_blank" rel="noopener noreferrer" className={`${buttonStyles.quiet} shrink-0 gap-2`}>
                <ChatIcon /> Chat<span className="sr-only"> with {name} on WhatsApp</span>
              </a>
            )}
          </li>
        ))}
      </ul>
      {!group.showsNumbers && group.isMember && !(group.hasClosed && others.length === 0) && (
        <p className="mt-4 rounded-lg bg-paper p-3 text-sm">
          {group.hasDeparted
            ? "This trip is over, so phone numbers are private again."
            : `Numbers show up here ${timeBeforeDeparture} before you leave, or sooner if the cab fills up.`}
        </p>
      )}
      {others.length === 0 && group.isAccepting && <p className="mt-3 text-muted">You’re the first one here.</p>}
      {others.some(({ phone }) => phone) && (
        <p className="mt-4 text-sm text-muted">This is a demo with made-up numbers, so WhatsApp won’t find them.</p>
      )}
    </Card>
  );
}

/** For someone who came too late: what else goes their way (REQ-6 and REQ-15). */
async function OtherGroups({ group, studentId, now }: { group: GroupView; studentId: string; now: Date }) {
  const { close, other } = await searchGroups(studentId, group, now);
  const groups = [...close, ...other];
  return (
    <section className="my-4">
      <h2 className="text-xl font-bold">{groups.length > 0 ? "Other groups for this trip" : "Still need a ride?"}</h2>
      <ul className="mt-4 grid gap-3">
        {groups.map((each) => (
          <li key={each.id}>
            <GroupCard group={each} day={formatDay(each.departsAt, now)} />
          </li>
        ))}
      </ul>
      <Link href={withTrip(SEARCH_PATH, draftOf(group))} className={`${buttonStyles.quiet} mt-4`}>
        Search for the same trip
      </Link>
    </section>
  );
}
