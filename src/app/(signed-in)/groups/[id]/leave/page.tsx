import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { buttonStyles } from "@/components/button-styles";
import { Question } from "@/components/question";
import { cancelBookingToo, willBeTold } from "@/messages";
import { leavingTerms, timeBeforeDeparture } from "@/rules/groups";
import { groupPath } from "@/rules/paths";
import { loadGroup, waitingIn, type GroupView } from "../load-group";

export async function generateMetadata({ params }: PageProps<"/groups/[id]/leave">): Promise<Metadata> {
  const { group } = await loadGroup((await params).id);
  return { title: group?.isMember ? questionFor(group).title : "Page not found" };
}

/** Asks before a member gives up their seat (REQ-10). */
export default async function LeavePage({ params }: PageProps<"/groups/[id]/leave">) {
  const { user, now, group } = await loadGroup((await params).id);
  if (!group) notFound();
  // Whoever is not in the group, or whose ride has left, has nothing to give up.
  if (!group.isMember || group.hasDeparted) redirect(groupPath(group.id));

  const { title, lines, keep, button, whileBusy } = questionFor(group);
  return (
    <Question
      title={title}
      trip={group}
      now={now}
      lines={lines}
      keep={keep}
      backTo={groupPath(group.id)}
      action={
        // Also for an organiser who is alone. If someone has joined in the meantime, they take over.
        <ActionButton
          address={`/api/groups/${group.id}/leave`}
          body={{ seen: leavingTerms(group, user.id) }}
          leadsTo={groupPath(group.id)}
          style={`${buttonStyles.danger} px-2!`}
          whileBusy={whileBusy}
        >
          {button}
        </ActionButton>
      }
    />
  );
}

/** What leaving means for this member and for the others. */
function questionFor(group: GroupView) {
  const { people, requests, members, joining, hasClosed, booking, isBooking } = group;
  const leaving = { title: "Leave this ride?", keep: "Keep my seat", button: "Leave", whileBusy: "Leaving…" };
  let comeBack = "You can join again later if there’s a seat.";
  if (joining === "approval") comeBack = "To join again, you’ll have to send a new request.";
  if (isBooking) comeBack = "You won’t be able to join again.";
  if (hasClosed) comeBack = `You won’t be able to join again, because the ride leaves in less than ${timeBeforeDeparture}.`;
  // Before anything else, because the others may be counting on this seat (REQ-10).
  const warnings = { not_booked: [], booking: ["Booking has already started."], booked: ["This ride is already booked."] }[booking];

  // Only the organiser gets the requests.
  if (!requests) return { ...leaving, lines: [...warnings, "Everyone else in the ride will be notified.", comeBack] };
  if (members > 1) {
    // Whoever joined first comes right after the organiser.
    const next = people![1]!.name;
    const booked = booking === "booked" ? [`This ride is already booked. Share the booking details with ${next} before you leave.`] : warnings;
    return { ...leaving, lines: [...booked, `${next} will take over. Everyone in the ride will be notified.`, comeBack] };
  }
  const waiting = waitingIn(group);
  return {
    title: "Cancel this ride?",
    keep: "Keep the ride",
    button: "Cancel ride",
    whileBusy: "Cancelling…",
    lines: [
      "Nobody else is in this ride.",
      ...(isBooking ? [cancelBookingToo] : []),
      ...(waiting.length > 0 ? [willBeTold(waiting)] : []),
      "This can’t be undone.",
    ],
  };
}
