"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type SubmitEvent } from "react";
import { changeInput } from "@/rules/groups";
import { changePath, groupPath } from "@/rules/paths";
import type { Place } from "@/rules/places";
import { problemsOf } from "@/rules/problems";
import { formatMoment } from "@/rules/time";
import type { TripDraft } from "@/rules/trip-address";
import { buttonStyles } from "./button-styles";
import { CampusEnd, spotLabel } from "./campus-end";
import { DepartureFields } from "./departure-fields";
import { Problem } from "./field";
import { PlaceField } from "./place-field";
import { RouteLine } from "./route-line";
import { FareField, readFare, SeatChoice } from "./seats-and-fare";
import { send } from "./send";
import { showAll } from "./show-all";
import { useDraft } from "./use-draft";
import { useEarlyInput } from "./use-early-input";
import { useIsReady } from "./use-is-ready";
import { useProblems } from "./use-problems";

type Changes = Partial<Pick<TripDraft, "place" | "campusPoint" | "departure"> & { seats: number; fare: string }>;

/**
 * What an organiser can change about a group. It only keeps, and only sends, what they have changed. So a page
 * that was open for a while does not bring back old values. The trip is only shown if it cannot change any more.
 */
export function ChangeForm({
  userId,
  groupId,
  group,
  departsAt,
  members,
  whyLocked,
  dates,
  now,
}: {
  userId: string;
  groupId: string;
  group: TripDraft & { place: Place; seats: number; fare: number | null };
  departsAt: Date;
  members: number;
  /** Why the trip cannot change any more. Nothing if it still can. */
  whyLocked?: string;
  dates: { first: string; last: string };
  /** The clock of the server, because the one of the device can be wrong. */
  now: number;
}) {
  const [changes, setChanges] = useState<Changes>({});
  const { form, problems, show, clear } = useProblems();
  const [refusal, setRefusal] = useState<{ message: string; yourGroups?: string[] }>();
  const [isSending, setIsSending] = useState(false);
  const [isLoading, startLoading] = useTransition();
  const isBusy = isSending || isLoading;
  const isReady = useIsReady();
  const router = useRouter();

  const { place, campusPoint, departure, seats, fare } = { ...group, fare: String(group.fare ?? ""), ...changes };
  const isFromCampus = group.direction === "from_campus";
  const isChanged = Object.keys(changes).length > 0;

  function change(more: Changes) {
    setChanges((before) => ({ ...before, ...more }));
    // It was about what they have just changed.
    setRefusal(undefined);
    for (const field of Object.keys(more)) clear(field);
  }
  const draftName = `${userId} ${changePath(groupId)}`;
  const forgetDraft = useDraft(draftName, isChanged ? changes : undefined, setChanges);
  useEarlyInput(form, ({ date, time, seats, fare }) => {
    if (date || time) change({ departure: { date: date ?? departure.date, time: time ?? departure.time } });
    if (seats) change({ seats: Number(seats) });
    if (fare !== undefined) change({ fare });
  });

  async function save() {
    const { fare: enteredFare, ...rest } = changes;
    const { seats: enteredSeats, ...trip } = rest;
    const values = {
      ...(whyLocked ? {} : trip),
      ...(enteredSeats !== undefined && { seats: enteredSeats }),
      ...(enteredFare !== undefined && { fare: readFare(enteredFare) }),
    };
    const { error } = changeInput(new Date(now)).safeParse(values);
    show(error ? problemsOf(error) : {});
    setRefusal(undefined);
    if (error) return;

    // Sending is not part of the transition. Otherwise no link on the site would work until the answer is there.
    setIsSending(true);
    const { ok, answer } = await send(`/api/groups/${groupId}/change`, values);
    if (ok) forgetDraft();
    if (!form.current) return;
    setIsSending(false);
    if (ok) {
      startLoading(() => {
        router.replace(groupPath(groupId));
        router.refresh();
      });
      return;
    }
    show(answer.problems ?? {});
    setRefusal(answer);
    // Somebody counts on the trip by now. The page then shows it without the fields, and the rest can still be saved.
    if (answer.isLocked) {
      setChanges((all) => Object.fromEntries(Object.entries(all).filter(([field]) => field === "seats" || field === "fare")));
      startLoading(() => router.refresh());
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isBusy) void save();
  }

  const ends = [
    <div key="campus" className="grid gap-1.5">
      <CampusEnd
        label={spotLabel(group.direction)}
        value={campusPoint}
        onChange={(point) => change({ campusPoint: point })}
      />
      <Problem>{problems.campusPoint}</Problem>
    </div>,
    <PlaceField
      key="place"
      draftName={`${draftName} place`}
      label={isFromCampus ? "Where to?" : "Where from?"}
      value={place}
      onChange={(place) => change({ place })}
      problem={problems.place}
    />,
  ];

  return (
    <form ref={form} noValidate autoComplete="off" onSubmit={submit} className="grid gap-5">
      {whyLocked ? (
        <div className="border-b border-line pb-5">
          <p className="mb-3 font-semibold">{formatMoment(departsAt, new Date(now))}</p>
          <RouteLine trip={group} />
          <p className="mt-3 text-sm text-muted">{whyLocked}</p>
        </div>
      ) : (
        <>
          {isFromCampus ? ends : ends.toReversed()}
          <DepartureFields value={departure} onChange={(departure) => change({ departure })} dates={dates} problem={problems.departure} />
        </>
      )}
      <SeatChoice value={seats} fewest={members} onChange={(seats) => change({ seats })} problem={problems.seats} />
      <FareField value={fare} onChange={(fare) => change({ fare })} problem={problems.fare} />

      <div role="alert" className="font-medium text-danger empty:hidden">
        {refusal && (
          <p ref={showAll}>
            {refusal.message}{" "}
            {refusal.yourGroups?.map((id) => (
              <Link key={id} href={groupPath(id)} className="inline-block py-2 text-ink underline underline-offset-4">
                View that ride
              </Link>
            ))}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 whitespace-nowrap">
        <Link href={groupPath(groupId)} replace onNavigate={forgetDraft} className={`${buttonStyles.quiet} px-2!`}>
          Keep as it is
        </Link>
        <button type="submit" disabled={!isReady} aria-disabled={isBusy} className={`${buttonStyles.primary} px-2!`}>
          {isBusy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
