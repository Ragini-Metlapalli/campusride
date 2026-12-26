import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ChangeForm } from "@/components/change-form";
import { FormCard } from "@/components/form-card";
import { groupPath } from "@/rules/paths";
import { draftOf } from "@/rules/trip-address";
import { daysToChoose } from "@/rules/trips";
import { canManage, loadGroup, whyTripIsLocked } from "../load-group";

export const metadata: Metadata = { title: "Edit this ride" };

/** The form for changing a group (REQ-11). */
export default async function ChangePage({ params }: PageProps<"/groups/[id]/change">) {
  const { user, now, group } = await loadGroup((await params).id);
  if (!group) notFound();
  if (!canManage(group)) redirect(groupPath(group.id));

  // Only what the form needs goes to the browser.
  const { direction, place, campusPoint, departsAt, members, seats, fare } = group;
  return (
    <div className="mx-auto max-w-xl py-8 sm:py-12">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Edit this ride</h1>
      <FormCard>
        <ChangeForm
          key={user.id}
          userId={user.id}
          groupId={group.id}
          group={{ ...draftOf({ direction, place, campusPoint, departsAt }), place, seats, fare }}
          departsAt={departsAt}
          members={members}
          whyLocked={whyTripIsLocked(group)}
          dates={daysToChoose(now)}
          now={now.getTime()}
        />
      </FormCard>
    </div>
  );
}
