import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BookingQuestion } from "@/components/booking-question";
import { groupPath } from "@/rules/paths";
import { listOf } from "@/rules/text";
import { canManage, loadGroup, waitingIn } from "../load-group";

export const metadata: Metadata = { title: "Update booking status" };

/** Lets the organiser say how far the booking is, and what that means for everyone (REQ-13). */
export default async function BookingPage({ params }: PageProps<"/groups/[id]/booking">) {
  const { now, group } = await loadGroup((await params).id);
  if (!group) notFound();
  if (!canManage(group)) redirect(groupPath(group.id));

  const waiting = waitingIn(group);
  const { id, direction, place, departsAt, booking, members, isFull, hasClosed } = group;
  return (
    <BookingQuestion
      groupId={id}
      trip={{ direction, place, departsAt }}
      now={now}
      current={booking}
      wouldOpen={!isFull && !hasClosed}
      isAlone={members === 1}
      waiting={waiting.length > 0 ? listOf(waiting) : undefined}
    />
  );
}
