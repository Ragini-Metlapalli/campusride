import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { buttonStyles } from "@/components/button-styles";
import { Question } from "@/components/question";
import { cancelBookingToo } from "@/messages";
import { groupPath, leavePath } from "@/rules/paths";
import { listOf } from "@/rules/text";
import { canManage, loadGroup, waitingIn } from "../load-group";

export const metadata: Metadata = { title: "Cancel this ride?" };

/** Asks before an organiser cancels the ride for everyone in it (REQ-11). */
export default async function CancelPage({ params }: PageProps<"/groups/[id]/cancel">) {
  const { now, group } = await loadGroup((await params).id);
  if (!group) notFound();
  if (!canManage(group)) redirect(groupPath(group.id));
  // Without anyone else in it, leaving is the same, and it does no harm if somebody joins at this moment.
  if (group.members === 1) redirect(leavePath(group.id));

  const people = group.people!.filter(({ isYou }) => !isYou);
  const others = people.map(({ name }) => name);
  const waiting = waitingIn(group);
  return (
    <Question
      title="Cancel this ride?"
      trip={group}
      now={now}
      lines={[
        `${listOf(others)} will lose their ${others.length === 1 ? "seat" : "seats"} and be notified.`,
        ...(group.isBooking ? [cancelBookingToo] : []),
        ...(waiting.length > 0 ? [`${listOf(waiting)} asked to join and will also be notified.`] : []),
        `If only your plans have changed, leave the ride instead, and ${others[0]} will take over.`,
        "This can’t be undone.",
      ]}
      keep="Keep the ride"
      backTo={groupPath(group.id)}
      action={
        <ActionButton
          address={`/api/groups/${group.id}/cancel`}
          body={{ others: people.map(({ studentId }) => studentId) }}
          leadsTo={groupPath(group.id)}
          style={`${buttonStyles.danger} px-2!`}
          whileBusy="Cancelling…"
        >
          Cancel ride
        </ActionButton>
      }
    />
  );
}
