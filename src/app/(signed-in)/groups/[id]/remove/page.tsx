import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RemoveQuestion } from "@/components/remove-question";
import { groupPath } from "@/rules/paths";
import { canManage, loadGroup } from "../load-group";

export const metadata: Metadata = { title: "Remove someone" };

/** Lets the organiser choose whom to remove, and says what that means (REQ-11). */
export default async function RemovePage({ params }: PageProps<"/groups/[id]/remove">) {
  const { now, group } = await loadGroup((await params).id);
  if (!group) notFound();
  if (!canManage(group) || group.members === 1) redirect(groupPath(group.id));

  const others = group.people!.filter(({ isYou }) => !isYou).map(({ studentId, name }) => ({ id: studentId!, name }));
  const { id, direction, place, departsAt } = group;
  return <RemoveQuestion groupId={id} trip={{ direction, place, departsAt }} now={now} others={others} />;
}
