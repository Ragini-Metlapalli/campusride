"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode, type SubmitEvent } from "react";
import { groupInput, type joiningTypes, type Leaving } from "@/rules/groups";
import { groupPath, NEW_GROUP_PATH } from "@/rules/paths";
import { problemsOf } from "@/rules/problems";
import { editPath, type TripDraft } from "@/rules/trip-address";
import { buttonStyles, choiceStyle } from "./button-styles";
import { CampusEnd, spotLabel } from "./campus-end";
import { Problem } from "./field";
import { isTooSoon } from "./is-too-soon";
import { FareField, readFare, SeatChoice } from "./seats-and-fare";
import { send } from "./send";
import { showAll } from "./show-all";
import { useDraft } from "./use-draft";
import { useEarlyInput } from "./use-early-input";
import { useIsReady } from "./use-is-ready";
import { useProblems } from "./use-problems";

const joiningChoices: { value: (typeof joiningTypes)[number]; title: string; hint: string }[] = [
  { value: "open", title: "Anyone", hint: "They get a seat right away." },
  { value: "approval", title: "People I accept", hint: "You accept or decline each request." },
];

/** What a student gives up for the new group. */
type Agreement = { requestsToWithdraw?: number; leaving?: Leaving };

/** What a new group needs besides the trip that the student searched for. The children show that trip. */
export function GroupForm({ userId, trip, now, children }: { userId: string; trip: TripDraft; now: number; children: ReactNode }) {
  const [group, setGroup] = useState({ campusPoint: trip.campusPoint, seats: 4, joining: joiningChoices[0]!.value, fare: "" });
  const [isChanged, setIsChanged] = useState(false);
  const { form, problems, show, clear } = useProblems();
  /** With "requestsToWithdraw" or "leaving", it is a question, and the student only has to agree to that. */
  const [refusal, setRefusal] = useState<
    { message: string; appearedAt: number; yourGroups?: string[] } & Agreement
  >();
  const isQuestion = Boolean(refusal?.requestsToWithdraw || refusal?.leaving);
  const [isSending, setIsSending] = useState(false);
  const [isLoading, startLoading] = useTransition();
  const isBusy = isSending || isLoading;
  const isReady = useIsReady();
  const router = useRouter();

  const { campusPoint, seats, joining, fare } = group;

  function change(changes: Partial<typeof group>) {
    setGroup((before) => ({ ...before, ...changes }));
    setIsChanged(true);
    for (const field of Object.keys(changes)) clear(field);
  }

  // The same draft for every trip, so that a change of the time does not set back how others join. Only the
  // fare depends on where the ride goes.
  const goesTo = trip.place?.name;
  const forgetDraft = useDraft(`${userId} ${NEW_GROUP_PATH}`, isChanged ? { ...group, goesTo } : undefined, (draft) => {
    const { goesTo: wentTo, ...before } = draft;
    setGroup(wentTo === goesTo ? before : { ...before, fare: "" });
  });
  useEarlyInput(form, (early) => {
    setGroup((before) => ({
      ...before,
      seats: early.seats ? Number(early.seats) : before.seats,
      joining: joiningChoices.find(({ value }) => value === early.joining)?.value ?? before.joining,
      fare: early.fare ?? before.fare,
    }));
    setIsChanged(true);
  });

  // The trip itself is changed in the search, so what is wrong with it is said next to the button.
  const problemOfTrip = problems.place ?? problems.departure;

  async function create({ requestsToWithdraw, leaving }: Agreement = {}) {
    const values = {
      ...trip,
      campusPoint,
      seats,
      fare: readFare(fare),
      joining,
      requestsToWithdraw,
      leaving,
    };
    const { error } = groupInput(new Date(now)).safeParse(values);
    show(error ? problemsOf(error) : {});
    setRefusal(undefined);
    if (error) return;

    // Sending is not part of the transition. Otherwise no link on the site would work until the answer is there.
    setIsSending(true);
    const { ok, answer } = await send("/api/groups", values);
    if (ok) forgetDraft();
    // Whoever has gone to another page in the meantime stays there. The new group is in My trips.
    if (!form.current) return;
    setIsSending(false);
    if (ok) {
      startLoading(() => {
        router.push(groupPath(answer.id!));
        // So that Back does not lead to results that still offer to start this group.
        router.refresh();
      });
      return;
    }
    show(answer.problems ?? {});
    setRefusal({ ...answer, appearedAt: performance.now() });
  }

  function agree() {
    // The second tap on "Create ride" can come just when the question has taken its place.
    if (!isTooSoon(refusal!.appearedAt)) void create(refusal);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isBusy) void create();
  }

  return (
    <form ref={form} noValidate autoComplete="off" onSubmit={submit} className="grid gap-5">
      <div className="border-b border-line pb-5">{children}</div>

      <div className="grid gap-1.5">
        <CampusEnd
          label={spotLabel(trip.direction)}
          value={campusPoint}
          onChange={(point) => change({ campusPoint: point })}
        />
        <Problem>{problems.campusPoint}</Problem>
      </div>

      <SeatChoice value={seats} onChange={(seats) => change({ seats })} problem={problems.seats} />

      <fieldset>
        <legend className="font-medium">Who can join?</legend>
        <div className="mt-1.5 grid gap-2 min-[400px]:grid-cols-2">
          {joiningChoices.map(({ value, title, hint }) => (
            <label
              key={value}
              className={`${choiceStyle} px-3 py-2`}
            >
              <input
                type="radio"
                name="joining"
                value={value}
                checked={joining === value}
                onChange={() => change({ joining: value })}
                className="sr-only"
              />
              <span className="block font-semibold">{title}</span>
              <span className="block text-sm">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <FareField value={fare} onChange={(fare) => change({ fare })} problem={problems.fare} />

      <div role="alert" className={`font-medium empty:hidden ${isQuestion ? "" : "text-danger"}`}>
        {problemOfTrip && (
          <p ref={showAll}>
            {problemOfTrip}{" "}
            <Link href={editPath(trip)} className="inline-block py-2 text-ink underline underline-offset-4">
              Change the trip
            </Link>
          </p>
        )}
        {refusal && !problemOfTrip && (
          <p ref={showAll}>
            {refusal.message}{" "}
            {refusal.yourGroups?.map((id) => (
              <Link key={id} href={groupPath(id)} className="mr-4 inline-block py-2 text-ink underline underline-offset-4">
                View your ride
              </Link>
            ))}
          </p>
        )}
      </div>
      {isQuestion ? (
        // Pressing Enter twice must not agree to something that nobody has read yet. So this is another button,
        // and the form itself never agrees.
        <button key="agree" ref={showAll} type="button" onClick={agree} className={buttonStyles.primary}>
          {refusal?.leaving?.length ? "Switch to my new ride" : "Create my ride anyway"}
        </button>
      ) : (
        <button key="start" type="submit" disabled={!isReady} aria-disabled={isBusy} className={buttonStyles.primary}>
          {isBusy ? "Creating…" : "Create ride"}
        </button>
      )}
    </form>
  );
}
