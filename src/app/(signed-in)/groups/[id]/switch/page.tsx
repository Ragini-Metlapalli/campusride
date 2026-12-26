import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { buttonStyles } from "@/components/button-styles";
import { Question } from "@/components/question";
import { RouteLine } from "@/components/route-line";
import { seatsText, shareOf } from "@/rules/groups";
import { groupPath } from "@/rules/paths";
import { detailsOf } from "@/server/details";
import { findRidesToLeave } from "@/server/groups";
import { loadGroup, whatOthersSee } from "../load-group";

export const metadata: Metadata = { title: "Switch to this ride?" };

/** Asks before someone gives up their ride for this one. Leaving and joining then happen in one step (REQ-9). */
export default async function SwitchPage({ params }: PageProps<"/groups/[id]/switch">) {
  const { user, now, group } = await loadGroup((await params).id);
  if (!group) notFound();
  const rides = group.isMember ? [] : await findRidesToLeave(user.id, group, now);
  if (group.isMember || !group.isAccepting || group.joining !== "open" || group.yourExit === "removed") {
    redirect(groupPath(group.id));
  }
  // Without a ride to give up, for example because it was cancelled a moment ago, it is only about joining.
  const hasRide = rides.length > 0;
  const share = group.fare && shareOf(group.fare, group.members, { isMember: false, couldGetIn: true });
  return (
    <Question
      title={hasRide ? "Switch to this ride?" : "Join this ride?"}
      trip={group}
      now={now}
      lines={[...(hasRide ? rides.map(({ text }) => text) : ["You don’t have another ride for this trip."]), whatOthersSee(group)]}
      keep={hasRide ? "Keep my ride" : "Don’t join"}
      backTo={groupPath(group.id)}
      action={
        <ActionButton
          address={`/api/groups/${group.id}/join`}
          body={{ details: detailsOf(group), leaving: rides.map(({ id, seen }) => ({ id, seen })) }}
          leadsTo={groupPath(group.id)}
          style={`${buttonStyles.primary} px-2!`}
          whileBusy={hasRide ? "Switching…" : "Joining…"}
        >
          {hasRide ? "Switch" : "Join"}
        </ActionButton>
      }
    >
      {/* Everything that the yes stands for (DEC-17). So if something changes in the meantime, it can be seen here. */}
      <div className="mt-5 border-t border-line pt-5 wrap-anywhere">
        <RouteLine trip={group} />
        <p className="mt-3 text-sm text-muted">
          With {group.organiser} · {seatsText(group.seatsLeft)}
          {share && ` · ${share.before}${share.amount}`}
        </p>
      </div>
    </Question>
  );
}
