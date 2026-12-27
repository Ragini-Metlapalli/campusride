import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionButton, ActionMessage, Actions } from "@/components/action-button";
import { Announcement } from "@/components/announcement";
import { buttonStyles } from "@/components/button-styles";
import { ChangeNotice } from "@/components/change-notice";
import { GroupCard } from "@/components/group-card";
import { ArrowIcon, CabIcon, ChatIcon, ShareIcon } from "@/components/icons";
import { KeepFresh } from "@/components/keep-fresh";
import { PinMap } from "@/components/pin-map";
import { RouteLine } from "@/components/route-line";
import { Seats } from "@/components/seats";
import { YourGroups } from "@/components/your-groups";
import { env } from "@/env";
import { noSeatForNow } from "@/messages";
import { bookingLabels, closingTime, rupees, seatsText, shareOf, timeBeforeDeparture, whenNumbersShow } from "@/rules/groups";
import { bookingPath, cancelPath, changePath, groupPath, leavePath, removePath, SEARCH_PATH, switchPath } from "@/rules/paths";
import { formatDay, formatLongDay, formatMoment, formatTime, inSentence, nightOf } from "@/rules/time";
import { draftOf, withTrip } from "@/rules/trip-address";
import { endsOf } from "@/rules/trips";
import { chatLink, shareLink } from "@/rules/whatsapp";
import { detailsOf } from "@/server/details";
import { searchGroups } from "@/server/groups";
import { canManage, loadGroup, whatOthersSee, whyTripIsLocked, type GroupView } from "./load-group";

export async function generateMetadata({ params }: PageProps<"/groups/[id]">): Promise<Metadata> {
  const { group } = await loadGroup((await params).id);
  return { title: group ? `Ride to ${endsOf(group).to}` : "Page not found" };
}

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { user, now, group } = await loadGroup((await params).id);
  if (!group) notFound();

  const pickup = group.direction === "from_campus" ? group.campusPoint : group.place;
  const night = nightOf(group.departsAt);
  // Nobody gets in here any more, unless they have asked and still wait for an answer.
  const isOver = hasNoChance(group) || (!group.isAccepting && !isWaiting(group));
  const needsAnother = !group.isMember && (isOver || hasLeft(group)) && group.yourGroups.length === 0;
  // After joining, this is where the keyboard goes on.
  const nextStep = (
    <div tabIndex={-1} className="not-has-[h2,p,button,a,[role=alert]:not(:empty)]:hidden">
      <NextStep group={group} now={now} />
    </div>
  );
  // That it was cancelled, or that they are out, comes before anything else about the ride.
  const isGone = !group.isActive || (group.yourExit !== null && !isWaiting(group));
  const news = stepOf(group);
  return (
    <div className="grid gap-4 py-6 sm:py-10">
      <KeepFresh />
      <Announcement>{newsFor(group)}</Announcement>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h1 className="min-w-0 text-2xl font-bold tracking-tight text-balance wrap-anywhere sm:text-3xl">
          Ride to {endsOf(group).to}
        </h1>
        {/* The organiser finds it in the card for the next step. For everyone else, its place stays the same when nobody
            can join any more. Otherwise the title would have more room, and everything below it would jump. */}
        {!isOrganiser(group) && (
          <ShareButton group={group} style={`${buttonStyles.quiet} ${group.isAccepting && !hasNoChance(group) ? "" : "invisible"}`} isSmall />
        )}
      </div>

      {/* On a phone, everything is in one column. On a computer, the trip is on the left, and who and where on the right. */}
      <div
        className={`grid items-start gap-4 *:min-w-0 ${group.isActive ? "md:grid-cols-[1fr_20rem] lg:grid-cols-[1fr_24rem] lg:grid-rows-[auto_1fr]" : ""}`}
      >
        <div className="grid gap-4 *:min-w-0">
          {isGone && !hasLeft(group) && nextStep}
          {hasLeft(group) && <Card title={news?.title}>{news?.text && <p>{news.text}</p>}</Card>}
          {/* The card stays while they wait again. Without it, "Cancel request" would move to where they have just pressed. */}
          {group.yourExit === "left" && isWaiting(group) && (
            <Card title="You left this ride">
              <p>You’ve asked to join again.</p>
            </Card>
          )}
          <Card>
            <p className="mb-5">
              <span className="mr-2 text-3xl font-bold tracking-tight">{formatTime(group.departsAt)}</span>{" "}
              <span className="inline-block font-medium">{formatLongDay(group.departsAt, now)}</span>
              {night && <span className="block text-sm text-muted">That’s late on {night} night.</span>}
            </p>
            <RouteLine trip={group} />
            {group.isActive && (
              <div className="@container mt-5 border-t border-line pt-5">
                {/* One line of its own, always there until departure, so that nothing below it moves when it changes.
                    After that, it only matters whether the ride was booked. */}
                {(!group.hasDeparted || group.booking === "booked") && (
                  <p className="mb-4 flex items-center gap-2 font-semibold">
                    <CabIcon /> {bookingLabels[group.booking]}
                  </p>
                )}
                <div className="grid gap-x-8 gap-y-4 @lg:grid-cols-[minmax(6.5rem,auto)_1fr]">
                  <Seats members={group.members} seats={group.seats} isOpen={group.isAccepting} />
                  {group.fare && <Fare group={group} fare={group.fare} />}
                </div>
              </div>
            )}
          </Card>
          <Requests group={group} />
          {(!isGone || hasLeft(group)) && nextStep}
          <Manage group={group} />
        </div>

        {/* Whoever cannot get in wants to see the alternatives first, and not who else is in. */}
        {needsAnother && (
          <div className="md:row-start-2 md:max-lg:col-span-full">
            <OtherGroups group={group} studentId={user.id} now={now} />
          </div>
        )}
        {group.isActive && (
          <div className="grid gap-4 *:min-w-0 md:col-start-2 md:row-start-1 lg:row-span-2">
            <People group={group} />
            <Card title="Pickup point">
              <PinMap pin={pickup} label={`Map with the pickup point at ${endsOf(group).from}`} />
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * What a screen reader says when it changes: where this user stands, or what is new for someone who can still join or
 * ask. With a full stop after each part, so that it pauses between them.
 */
function newsFor(group: GroupView) {
  const step = stepOf(group);
  const parts = [step?.title, isWaiting(group) ? waitingText(group) : step?.text];
  if (!step && couldGetIn(group)) {
    if (group.yourRequest?.state === "withdrawn") parts.push("Request cancelled");
    parts.push(seatsText(group.seatsLeft));
    // Whoever takes the last seat shows their phone number at once.
    if (group.seatsLeft === 1 && canEnter(group)) parts.push(whatOthersSee(group));
  }
  return parts
    .filter((part) => part !== undefined)
    .map((part) => part.replace(/[^.!?]$/, "$&."))
    .join(" ");
}

function Card({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 wrap-anywhere">
      {title && <h2 className="font-bold not-last:mb-3">{title}</h2>}
      {children}
    </section>
  );
}

const isWaiting = ({ yourRequest }: GroupView) => yourRequest?.state === "waiting";
/** The organiser said no, did not answer in time, or has removed this user. */
const hasNoChance = ({ yourRequest, yourExit }: GroupView) =>
  yourRequest?.state === "rejected" || yourRequest?.state === "expired" || yourExit === "removed";
/** Someone who is not in the group yet, but might be soon. They may be waiting for an answer already. */
const couldGetIn = (group: GroupView) =>
  group.isAccepting && !group.isMember && !hasNoChance(group) && (group.yourGroups.length === 0 || group.joining === "open");
/** Someone who gets a button to join or to ask. Whoever has a ride has to give it up first. */
const canEnter = (group: GroupView) => couldGetIn(group) && !isWaiting(group) && group.yourGroups.length === 0;
/**
 * Someone who has left by themselves. They read that at the top of the page. The way back in, and why it did not
 * work, has its usual place below the trip. At the top, it would be right where they have just pressed "Leave", so one
 * tap more would bring them back.
 */
const hasLeft = (group: GroupView) =>
  group.isActive && group.yourExit === "left" && !isWaiting(group) && group.yourGroups.length === 0;
/** Only the organiser gets the requests, also when there are none. */
const isOrganiser = ({ requests }: GroupView) => requests !== null;

/** What this user can do here: join, ask, share, or see why nothing of that is possible. */
function NextStep({ group, now }: { group: GroupView; now: Date }) {
  const step = hasLeft(group) ? undefined : stepOf(group);
  const hasRide = group.yourGroups.length > 0;
  if (hasRide) {
    return (
      <div className="grid gap-4">
        {step && <Card title={step.title}>{step.text && <p>{step.text}</p>}</Card>}
        <YourGroups groups={group.yourGroups} now={now}>
          {couldGetIn(group) && (
            <>
              <Link href={switchPath(group.id)} className={`${buttonStyles.primary} mt-2 w-full`}>
                Switch to this ride
              </Link>
              {/* Below the button, so that it does not move when this appears. */}
              <div className="mt-3 has-[p:empty]:sr-only">
                <ChangeNotice details={detailsOf(group)} />
              </div>
            </>
          )}
          {group.isAccepting && !hasNoChance(group) && group.joining === "approval" && (
            <p className="mt-1 text-sm text-muted">To send a request here, leave your current ride first. The request may still be declined.</p>
          )}
        </YourGroups>
      </div>
    );
  }
  const requestEnds = `If there’s no reply by ${inSentence(formatMoment(closingTime(group.departsAt), now))}, your request expires.`;
  const enterStyle = group.yourExit ? buttonStyles.quiet : buttonStyles.primary;
  return (
    <Card title={step?.title}>
      {/* Whoever comes from a list could still be tapping the card that has led here. */}
      <Actions waits>
        {/* If the title says everything, there is no room left empty below it. */}
        <div className="grid gap-4 not-has-[>:not(:empty)]:-mb-3">
          {isWaiting(group) && (
            <p>
              {waitingText(group)} {requestEnds}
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
            <ActionButton address={`/api/groups/${group.id}/join`} body={{ details: detailsOf(group) }} isOffered={canEnter(group)} style={enterStyle} whileBusy="Joining…">
              {group.yourExit ? "Join again" : "Join this ride"}
            </ActionButton>
          ) : (
            <ActionButton address={`/api/groups/${group.id}/ask`} body={{ details: detailsOf(group) }} isOffered={canEnter(group)} style={enterStyle} whileBusy="Sending…">
              {group.yourExit ? "Request to join again" : "Request to join"}
            </ActionButton>
          )}
          {/* After a press on old details, the message says the same as the notice, and takes its place. */}
          <ActionMessage>{canEnter(group) && <ChangeNotice details={detailsOf(group)} />}</ActionMessage>
          {step?.text && <p>{step.text}</p>}
          {group.isAccepting && isOrganiser(group) && (
            <ShareButton group={group} style={group.members === 1 ? buttonStyles.primary : buttonStyles.quiet} />
          )}
          {canEnter(group) && (
            <p className="text-sm text-muted">
              {group.joining === "approval" && `${group.organiser} will see your name and email, and can accept or decline. ${requestEnds} `}
              {whatOthersSee(group)}
            </p>
          )}
        </div>
      </Actions>
    </Card>
  );
}

const waitingText = ({ isFull, organiser }: GroupView) =>
  isFull
    ? `This ride is full right now. If a seat opens up, ${organiser} can still accept you.`
    : `You’ll see ${organiser}’s reply here and in your notifications.`;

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

  const { isActive, isBooking, hasDeparted, isFull, hasClosed, joining, yourRequest, yourExit, yourGroups } = group;
  if (!isActive) return { title: "This ride was cancelled" };
  // Without a name, because someone else may manage the ride by now.
  if (yourRequest?.state === "rejected") return { title: "Your request was declined" };
  if (hasDeparted) return { title: "This ride has left" };
  if (yourRequest?.state === "expired") return { title: "Your request expired", text: "There was no reply in time." };
  if (yourExit === "removed") return { title: "You were removed from this ride" };
  if (yourExit) {
    let text: string | undefined;
    // With another ride, that one has to go first, and the page says so below.
    if (yourGroups.length === 0) text = `You can ${joining === "open" ? "join again" : "send a new request"} if you change your mind.`;
    if (isFull) text = "All seats are taken now.";
    if (isBooking) text = "Booking has started, so you can’t join again.";
    if (hasClosed) text = `The ride leaves in less than ${timeBeforeDeparture}, so you can’t join again.`;
    return { title: "You left this ride", text };
  }
  if (isBooking) return { title: "This ride is closed", text: "Booking has started, so you can’t join any more." };
  if (isFull) return { title: "This ride is full", text: "All seats are taken." };
  if (hasClosed) return { title: "Too late to join", text: `This ride leaves in less than ${timeBeforeDeparture}.` };
}

function memberStep(group: GroupView) {
  const { showsNumbers, hasDeparted, hasClosed, isAccepting, isFull, booking, organiser, members } = group;
  if (showsNumbers && hasDeparted) {
    return { title: "Have a good trip!", text: members > 1 ? "You can still call or message the others here." : undefined };
  }
  if (hasDeparted) return { title: "This ride is over" };
  if (!isAccepting && members === 1) {
    // The one before them may have booked it already.
    const check = group.hasTakenOver && booking === "booking" ? "It may already be booked, so check that first. " : "";
    const why = hasClosed
      ? `New people can’t join any more, because the ride leaves in less than ${timeBeforeDeparture}.`
      : `New people can’t join, because booking has started. To let them join, change the booking status to “${bookingLabels.not_booked}”.`;
    return { title: "Nobody else is in your ride", text: check + why };
  }
  const meet = "Get in touch, and agree on where to meet.";
  if (booking === "booked") return { title: "Your ride is booked", text: meet };
  if (booking === "booking") {
    if (!isOrganiser(group)) return { title: `${organiser} is booking this ride`, text: meet };
    // The one before them may have booked it already.
    return group.hasTakenOver
      ? { title: "You manage this ride now", text: `Update the status if it’s already booked, or once you’ve booked it. ${meet}` }
      : { title: "You’re booking this ride", text: `Update the status once it’s booked. ${meet}` };
  }
  // Nothing is booked yet, so everyone has to know whose turn it is.
  const book = isOrganiser(group)
    ? "Book a cab or an auto in any app, and update the booking status below."
    : `${organiser} manages the booking. ${meet}`;
  if (isFull) return { title: "Your ride is full", text: book };
  if (!isAccepting) return { title: "Leaving soon", text: `You leave in less than ${timeBeforeDeparture}. ${book}` };
  if (!isOrganiser(group)) return { title: "You’re in!", text: "When someone else joins, you’ll see it here and in your notifications." };
  // Whoever created the ride knows that they are in. Someone who has taken it over reads that.
  return {
    title: group.hasTakenOver ? "You manage this ride now" : "Others can join your ride",
    text: "Share it with people going the same way.",
  };
}

/** Everything that a member can do with the group, in one place. Each line leads to a page that explains it first. */
function Manage({ group }: { group: GroupView }) {
  if (!group.isMember || group.hasDeparted) return null;
  const isAlone = group.members === 1;
  return (
    <Card title={isOrganiser(group) ? "Manage your ride" : undefined}>
      {isOrganiser(group) && <p className="mb-3 text-sm text-muted">Only you can see these options.</p>}
      <ul className="-my-2 divide-y divide-line">
        {canManage(group) && (!isAlone || group.isBooking) && (
          <ManageLine href={bookingPath(group.id)} title="Update booking status">
            {bookingLabels[group.booking]}
          </ManageLine>
        )}
        {canManage(group) && (
          <ManageLine href={changePath(group.id)} title="Edit this ride">
            {whyTripIsLocked(group) ? "Seats and fare" : "Time, places, seats, and fare"}
          </ManageLine>
        )}
        {canManage(group) && !isAlone && (
          <ManageLine href={removePath(group.id)} title="Remove someone">
            They can’t join this ride again.
          </ManageLine>
        )}
        <ManageLine href={leavePath(group.id)} title={isAlone ? "Cancel this ride" : "Leave this ride"}>
          {isAlone && "Nobody else is in it."}
          {!isAlone && (canManage(group) ? `${group.people![1]!.name} will take over.` : "Give up your seat.")}
        </ManageLine>
        {canManage(group) && !isAlone && (
          <ManageLine href={cancelPath(group.id)} title="Cancel this ride">
            Everyone will lose their seat.
          </ManageLine>
        )}
      </ul>
    </Card>
  );
}

function ManageLine({ href, title, children }: { href: string; title: string; children: ReactNode }) {
  return (
    <li>
      <Link href={href} prefetch={false} className="group/line flex min-h-14 items-center justify-between gap-4 py-2">
        <span className="min-w-0">
          <span className="block font-semibold group-hover/line:underline">{title}</span>
          <span className="block text-sm text-muted">{children}</span>
        </span>
        <ArrowIcon />
      </Link>
    </li>
  );
}

/** What the ride costs the person who is looking. The organiser typed the fare, so it is only an estimate. */
function Fare({ group, fare }: { group: GroupView; fare: number }) {
  const { people, before, amount, after } = shareOf(fare, group.members, {
    isMember: group.isMember,
    couldGetIn: couldGetIn(group),
  });
  const split = people === 1 ? "" : `, split between ${people}${couldGetIn(group) ? ", including you" : ""}`;
  const [estimate, cheaper] = [`Estimate: ${rupees(fare)} in total`, " It gets cheaper as more people join."];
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
        <p className="text-muted">No requests yet. You’ll see new ones here and in your notifications.</p>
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
      <p role="status" className="mt-4 empty:sr-only">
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
    const others = group.members - 1;
    return (
      <Card title="Who’s in">
        <p>
          <span className="font-semibold">{group.organiser}</span>
          {others > 0 && ` and ${others} ${others === 1 ? "other" : "others"}`}
        </p>
        {canEnter(group) && others > 0 && <p className="mt-1 text-muted">You’ll see everyone’s name once you’re in.</p>}
      </Card>
    );
  }
  const others = group.people.filter(({ isYou }) => !isYou);
  return (
    <Card title="Who’s in">
      <ul className="divide-y divide-line">
        {group.people.map(({ seatId, name, isYou, isOrganiser, phone }) => (
          <li key={seatId} className="flex items-center gap-x-3 py-3 first:pt-0 last:pb-0">
            <Initial name={name} />
            <span className="min-w-0 grow">
              <span className="block font-semibold">
                {name}
                {isYou && " (you)"}
              </span>
              <span className="block text-sm text-muted">{[isOrganiser && "Manages this ride", phone].filter(Boolean).join(" · ")}</span>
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
            ? "Phone numbers are hidden again."
            : `You can call or message each other here ${whenNumbersShow}.`}
        </p>
      )}
      {others.length === 0 && group.isAccepting && <p className="mt-3 text-muted">Nobody else is in this ride yet.</p>}
      {others.some(({ phone }) => phone) && (
        <p className="mt-4 text-sm text-muted">This is a demo with made-up numbers, so WhatsApp won’t find them.</p>
      )}
    </Card>
  );
}

/** For someone who came too late: what else goes their way (REQ-6 and REQ-15). */
async function OtherGroups({ group, studentId, now }: { group: GroupView; studentId: string; now: Date }) {
  const { close, other } = await searchGroups(studentId, group, now);
  // Someone who has left could join this one again. The button for that is above.
  const groups = [...close, ...other].filter(({ id }) => id !== group.id);
  return (
    <section className="my-4">
      <h2 className="text-xl font-bold">{groups.length > 0 ? "Other rides for this trip" : "Still need a ride?"}</h2>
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
