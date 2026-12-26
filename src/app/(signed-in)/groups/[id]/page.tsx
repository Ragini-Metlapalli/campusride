import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";
import { ActionButton, ActionMessage, Actions } from "@/components/action-button";
import { buttonStyles } from "@/components/button-styles";
import { GroupCard } from "@/components/group-card";
import { ChatIcon, ShareIcon } from "@/components/icons";
import { KeepFresh } from "@/components/keep-fresh";
import { PinMap } from "@/components/pin-map";
import { RouteLine } from "@/components/route-line";
import { Seats } from "@/components/seats";
import { YourGroups } from "@/components/your-groups";
import { env } from "@/env";
import { noSeatForNow } from "@/messages";
import { closingTime, rupees, shareOf, timeBeforeDeparture } from "@/rules/groups";
import { groupPath, SEARCH_PATH } from "@/rules/paths";
import { formatDay, formatLongDay, formatMoment, formatTime, inSentence, nightOf } from "@/rules/time";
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
  // Nobody gets in here any more, unless they have asked and still wait for an answer.
  const isOver = hasNoChance(group) || (!group.isAccepting && !isWaiting(group));
  const needsAnother = !group.isMember && isOver && group.yourGroups.length === 0;
  return (
    <div className="grid gap-4 py-6 sm:py-10">
      <KeepFresh />
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h1 className="min-w-0 text-2xl font-bold tracking-tight text-balance wrap-anywhere sm:text-3xl">
          Cab to {endsOf(group).to}
        </h1>
        {/* The organiser finds it in the card for the next step. For everyone else, its place stays the same when nobody
            can join any more. Otherwise the title would have more room, and everything below it would jump. */}
        {!isOrganiser(group) && (
          <ShareButton group={group} style={`${buttonStyles.quiet} ${group.isAccepting && !hasNoChance(group) ? "" : "invisible"}`} isSmall />
        )}
      </div>

      {/* On a phone, everything is in one column. On a computer, the trip is on the left, and who and where on the right. */}
      <div className="grid items-start gap-4 *:min-w-0 md:grid-cols-[1fr_20rem] lg:grid-cols-[1fr_24rem] lg:grid-rows-[auto_1fr]">
        <div className="grid gap-4 *:min-w-0">
          <Card>
            <p className="mb-5">
              <span className="mr-2 text-3xl font-bold tracking-tight">{formatTime(group.departsAt)}</span>{" "}
              <span className="inline-block font-medium">{formatLongDay(group.departsAt, now)}</span>
              {night && <span className="block text-sm text-muted">That’s late on {night} night.</span>}
            </p>
            <RouteLine trip={group} />
            <div className="@container mt-5 border-t border-line pt-5">
              <div className="grid gap-x-8 gap-y-4 @lg:grid-cols-[minmax(6.5rem,auto)_1fr]">
                <Seats
                  members={group.members}
                  seats={group.seats}
                  isOpen={group.isAccepting}
                  whenFull={group.isMember ? "All set" : "Full"}
                />
                {group.fare && <Fare group={group} fare={group.fare} />}
              </div>
            </div>
          </Card>
          <Requests group={group} />
          {/* After joining, this is what a screen reader reads out, and where the keyboard goes on. */}
          <div aria-live="polite" tabIndex={-1}>
            <NextStep group={group} now={now} />
          </div>
        </div>

        {/* Whoever cannot get in wants to see the alternatives first, and not who else is in. */}
        {needsAnother && (
          <div className="md:row-start-2 md:max-lg:col-span-full">
            <OtherGroups group={group} studentId={user.id} now={now} />
          </div>
        )}
        <div className="grid gap-4 *:min-w-0 md:col-start-2 md:row-start-1 lg:row-span-2">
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
    <section className="rounded-2xl border border-line bg-white p-5 wrap-anywhere">
      {title && <h2 className="mb-3 font-bold">{title}</h2>}
      {children}
    </section>
  );
}

const isWaiting = ({ yourRequest }: GroupView) => yourRequest?.state === "waiting";
/** The organiser said no, or did not answer in time. */
const hasNoChance = ({ yourRequest }: GroupView) => yourRequest?.state === "rejected" || yourRequest?.state === "expired";
/** Someone who is not in the group yet, but might be soon. They may be waiting for an answer already. */
const couldGetIn = (group: GroupView) =>
  group.isAccepting && !group.isMember && group.yourGroups.length === 0 && !hasNoChance(group);
/** Someone who gets a button to join or to ask. */
const canEnter = (group: GroupView) => couldGetIn(group) && !isWaiting(group);
/** Only the organiser gets the requests, also when there are none. */
const isOrganiser = ({ requests }: GroupView) => requests !== null;

/** What this user can do here: join, ask, share, or see why nothing of that is possible. */
function NextStep({ group, now }: { group: GroupView; now: Date }) {
  if (group.yourGroups.length > 0) return <YourGroups groups={group.yourGroups} now={now} />;

  const step = stepOf(group);
  const requestEnds = `If there’s no reply by ${inSentence(formatMoment(closingTime(group.departsAt), now))}, your request expires.`;
  return (
    <Card title={step?.title}>
      <Actions>
        <div className="grid gap-4">
          {isWaiting(group) && (
            <p>
              {group.isFull
                ? `The cab is full right now. If a seat opens up, ${group.organiser} can still accept you.`
                : `We’ll let you know as soon as ${group.organiser} replies.`}{" "}
              {requestEnds}
            </p>
          )}
          {/* Both buttons are always part of the card, also when they are not offered. So what one of them has to
              say, such as "Too late to cancel", is still there when the student is in the group a moment later. */}
          <ActionButton
            address={`/api/groups/${group.id}/withdraw`}
            isOffered={isWaiting(group)}
            style={buttonStyles.quiet}
            whileBusy="Cancelling…"
          >
            Cancel request
          </ActionButton>
          {group.joining === "open" ? (
            <ActionButton address={`/api/groups/${group.id}/join`} isOffered={canEnter(group)} whileBusy="Joining…">
              Join this group
            </ActionButton>
          ) : (
            <ActionButton address={`/api/groups/${group.id}/ask`} isOffered={canEnter(group)} whileBusy="Sending…">
              Request to join
            </ActionButton>
          )}
          <ActionMessage />
          {step?.text && <p>{step.text}</p>}
          {group.isAccepting && isOrganiser(group) && (
            <ShareButton group={group} style={group.members === 1 ? buttonStyles.primary : buttonStyles.quiet} />
          )}
          {canEnter(group) && (
            <p className="text-sm text-muted">
              {group.joining === "open"
                ? "The others will see your name. "
                : `${group.organiser} will see your name and email, and can accept or decline. ${requestEnds} `}
              {group.seatsLeft === 1
                ? lastSeat[group.joining]
                : `Your number stays private until the cab is full, or ${timeBeforeDeparture} before you leave.`}
            </p>
          )}
        </div>
      </Actions>
    </Card>
  );
}

/** For someone who would fill the cab. Then everyone in it sees the numbers at once. */
const lastSeat = {
  open: "You’d take the last seat, so everyone in the cab sees each other’s names and numbers right away.",
  approval: "This is the last seat. Once you’re accepted, everyone in the cab sees each other’s names and numbers.",
};

/** Small, it stands next to the title, and on a phone it is only the symbol. */
function ShareButton({ group, style, isSmall = false }: { group: GroupView; style: string; isSmall?: boolean }) {
  return (
    <a
      href={shareLink(group, new URL(groupPath(group.id), env.BETTER_AUTH_URL).href)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Share on WhatsApp"
      className={`${style} gap-2 ${isSmall ? "shrink-0 max-sm:w-11 max-sm:px-0" : ""}`}
    >
      <ShareIcon /> <span className={isSmall ? "max-sm:hidden" : ""}>Share on WhatsApp</span>
    </a>
  );
}

/** Where this user stands, in words. Nothing as long as they can join or ask. */
function stepOf(group: GroupView): { title: string; text?: string } | undefined {
  if (group.isMember) return memberStep(group);
  if (isWaiting(group)) return { title: "Request sent" };

  const { hasDeparted, isFull, hasClosed, seats, organiser, yourRequest } = group;
  const next = "Let’s find you another ride.";
  if (yourRequest?.state === "rejected") return { title: "Not this time", text: `${organiser} declined your request. ${next}` };
  if (hasDeparted) return { title: "This cab has left", text: next };
  if (yourRequest?.state === "expired") return { title: "Your request expired", text: `${organiser} didn’t reply in time. ${next}` };
  if (isFull) return { title: "This cab is full", text: `All ${seats} seats are taken. ${next}` };
  if (hasClosed) return { title: "Too late to join", text: `This cab leaves in less than ${timeBeforeDeparture}. ${next}` };
}

function memberStep(group: GroupView) {
  const { showsNumbers, hasDeparted, isAccepting, isFull, members, seats } = group;
  if (showsNumbers && hasDeparted) {
    return { title: "Have a good trip!", text: members > 1 ? "You can still reach the others here." : undefined };
  }
  if (hasDeparted) return { title: "That was your ride", text: "Hope you had a good trip!" };
  if (!isAccepting && members === 1) {
    return {
      title: "Nobody else joined this time",
      text: `Your group is closed now, because you leave in less than ${timeBeforeDeparture}.`,
    };
  }
  if (!isAccepting) {
    const reason = isFull ? `All ${seats} seats are taken.` : "It’s almost time to go.";
    return { title: "You’re all set!", text: `${reason} Say hi, and agree on where to meet.` };
  }
  if (!isOrganiser(group)) return { title: "You’re in!", text: "We’ll let you know when someone else joins." };
  // The organiser is in from the start, so nobody has to tell them that.
  const text = members === 1 ? "Share it with others going the same way." : "Know someone going the same way? There’s room for more.";
  return { title: "Your group is ready", text };
}

/** What the ride costs the person who is looking. The organiser typed the fare, so it is only an estimate. */
function Fare({ group, fare }: { group: GroupView; fare: number }) {
  const { people, before, amount, after } = shareOf(fare, group.members, {
    isMember: group.isMember,
    couldGetIn: couldGetIn(group),
  });
  const split = people === 1 ? "" : `, split between ${people}${couldGetIn(group) ? " with you" : ""}`;
  const [estimate, cheaper] = [`Estimate: ${rupees(fare)} for the cab`, " It gets cheaper as more people join."];
  return (
    <p>
      <span className="block font-bold">
        {before}
        {amount}
        {after}
      </span>
      {/* Always as high as the longest text. Otherwise, everything below would move when the first one joins. */}
      <span
        data-longest={`${estimate}.${cheaper}`}
        className="grid text-sm text-muted *:col-start-1 *:row-start-1 before:invisible before:col-start-1 before:row-start-1 before:content-[attr(data-longest)]"
      >
        <span>
          {estimate}
          {split}.{people === 1 && group.isAccepting && cheaper}
        </span>
      </span>
    </p>
  );
}

/**
 * Who has asked to join. Only the organiser gets this. Every row keeps its place and its height, whatever
 * happens. One line below the name says whose request it is, then what went wrong, and in the end what became
 * of it. So no button moves to where someone is about to press something else.
 */
function Requests({ group: { requests, joining, isFull, isAccepting } }: { group: GroupView }) {
  if (!requests || joining !== "approval") return null;
  if (requests.length === 0) {
    if (!isAccepting) return null;
    return (
      <Card title="Requests to join">
        <p className="text-muted">No requests yet. We’ll let you know when someone wants to join.</p>
      </Card>
    );
  }
  return (
    <Card title="Requests to join">
      <ul className="@container divide-y divide-line">
        {requests.map(({ id, state, name, email }) => (
          <li
            key={id}
            tabIndex={-1}
            className="grid grid-cols-[minmax(0,1fr)] items-center gap-3 py-3 first:pt-0 last:pb-0 @lg:grid-cols-[minmax(0,1fr)_16rem]"
          >
            <Actions isRow>
              {/* On a phone, the room for the buttons stays empty after the answer. So this moves to the middle. */}
              <span className={`flex items-center gap-3 ${state === "waiting" ? "" : "translate-y-7 @lg:translate-y-0"}`}>
                <Initial name={name} />
                <span className="min-w-0">
                  <span className="block font-semibold">{name}</span>
                  {/* Always one line. A long address is cut off, and only the pointer of a mouse shows the rest. */}
                  <span className="block h-5 truncate text-sm text-muted" title={email ?? undefined}>
                    <ActionMessage>{state === "waiting" ? email : outcomes[state]}</ActionMessage>
                  </span>
                </span>
              </span>
              {/* Two halves, so that a longer word, such as "Accepting…", does not push the other button aside. */}
              <span className="grid min-h-11 grid-cols-2 gap-2 whitespace-nowrap">
                <ActionButton
                  address={`/api/requests/${id}/approve`}
                  isOffered={state === "waiting"}
                  isPossible={!isFull}
                  style={`${buttonStyles.primary} px-2!`}
                  whileBusy="Accepting…"
                >
                  Accept<span className="sr-only"> {name}</span>
                </ActionButton>
                <ActionButton
                  address={`/api/requests/${id}/reject`}
                  isOffered={state === "waiting"}
                  style={`${buttonStyles.quiet} px-2!`}
                  whileBusy="Declining…"
                >
                  Decline<span className="sr-only"> {name}</span>
                </ActionButton>
              </span>
            </Actions>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-4 empty:hidden">
        {isFull && requests.some(({ state }) => state === "waiting") && noSeatForNow}
      </p>
    </Card>
  );
}

/** What became of a request, for the organiser. Someone who took it back does not have to say why (REQ-20). */
const outcomes = {
  approved: "Accepted",
  gone: "No longer in the ride",
  rejected: "Declined",
  expired: "Expired",
  withdrawn: "Cancelled",
  closed: "Closed",
};

/** The first letter of a name, instead of a picture. It can be longer than one character, as in some Indian scripts. */
function Initial({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cab font-bold">
      {[...name][0]}
    </span>
  );
}

function People({ group }: { group: GroupView }) {
  if (!group.people) {
    return (
      <Card title="Who’s in">
        <p>
          Organised by <span className="font-semibold">{group.organiser}</span>
          {group.members > 1 ? `, with ${group.members - 1} more.` : "."}
        </p>
        {canEnter(group) && <p className="mt-1 text-muted">Join to see everyone in the group.</p>}
      </Card>
    );
  }
  const others = group.people.filter(({ isYou }) => !isYou);
  return (
    <Card title="Who’s in">
      <ul className="divide-y divide-line">
        {group.people.map(({ name, isYou, isOrganiser, phone }, index) => (
          <li key={index} className="flex items-center gap-x-3 py-3 first:pt-0 last:pb-0">
            <Initial name={name} />
            <span className="min-w-0 grow">
              <span className="block font-semibold">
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
            ? "This trip is over, so phone numbers are hidden again."
            : `You’ll see everyone’s phone number here ${timeBeforeDeparture} before you leave, or as soon as the cab is full.`}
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
            <GroupCard group={each} day={formatDay(each.departsAt, now)} isAsked={each.isAsked} hasRide={each.hasRide} />
          </li>
        ))}
      </ul>
      <Link href={withTrip(SEARCH_PATH, draftOf(group))} className={`${buttonStyles.quiet} mt-4`}>
        Search for this trip
      </Link>
    </section>
  );
}
