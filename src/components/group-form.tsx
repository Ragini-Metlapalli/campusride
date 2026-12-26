"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode, type SubmitEvent } from "react";
import { groupInput, type joiningTypes } from "@/rules/groups";
import { groupPath, NEW_GROUP_PATH } from "@/rules/paths";
import { problemsOf } from "@/rules/problems";
import { editPath, type TripDraft } from "@/rules/trip-address";
import { settings } from "@/settings";
import { buttonStyles } from "./button-styles";
import { CampusEnd } from "./campus-end";
import { Field, Problem } from "./field";
import { isTooSoon } from "./is-too-soon";
import { send } from "./send";
import { showAll } from "./show-all";
import { useDraft } from "./use-draft";
import { useEarlyInput } from "./use-early-input";
import { useIsReady } from "./use-is-ready";
import { useProblems } from "./use-problems";

const { minSeats, maxSeats } = settings.group;
const seatChoices = Array.from({ length: maxSeats - minSeats + 1 }, (_, index) => minSeats + index);
const joiningChoices: { value: (typeof joiningTypes)[number]; title: string; hint: string }[] = [
  { value: "open", title: "Anyone", hint: "They get a seat right away." },
  { value: "approval", title: "People I accept", hint: "You get each request, and decide." },
];

/** What a new group needs besides the trip that the student searched for. The children show that trip. */
export function GroupForm({ userId, trip, now, children }: { userId: string; trip: TripDraft; now: number; children: ReactNode }) {
  const [group, setGroup] = useState({ campusPoint: trip.campusPoint, seats: 4, joining: joiningChoices[0]!.value, fare: "" });
  const [isChanged, setIsChanged] = useState(false);
  const { form, problems, show, clear } = useProblems();
  /** With "requestsToWithdraw", it is a question, and the student only has to agree to that. */
  const [refusal, setRefusal] = useState<{ message: string; appearedAt: number; yourGroups?: string[]; requestsToWithdraw?: number }>();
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
  // fare depends on where the cab goes.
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

  async function create(requestsToWithdraw?: number) {
    // "₹1,200" is fine too. Anything else that is not a number stays text, so that the check can refuse it.
    const amount = fare.replace(/[₹,\s]/g, "");
    const values = {
      ...trip,
      campusPoint,
      seats,
      fare: /^\d+$/.test(amount) ? Number(amount) : amount || null,
      joining,
      requestsToWithdraw,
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
    // The second tap on "Start group" can come just when the question has taken its place.
    if (!isTooSoon(refusal!.appearedAt)) void create(refusal!.requestsToWithdraw);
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
          label={trip.direction === "from_campus" ? "Where do you meet?" : "Where does the cab stop?"}
          value={campusPoint}
          onChange={(point) => change({ campusPoint: point })}
        />
        <Problem>{problems.campusPoint}</Problem>
      </div>

      <fieldset>
        <legend className="font-medium">Seats, including yours</legend>
        <div className="mt-1.5 flex gap-2">
          {seatChoices.map((choice) => (
            <label
              key={choice}
              className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-field font-semibold has-checked:border-ink has-checked:bg-cab has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
            >
              <input
                type="radio"
                name="seats"
                value={choice}
                checked={seats === choice}
                onChange={() => change({ seats: choice })}
                className="sr-only"
              />
              {choice}
            </label>
          ))}
        </div>
        <Problem>{problems.seats}</Problem>
      </fieldset>

      <fieldset>
        <legend className="font-medium">Who can join?</legend>
        <div className="mt-1.5 grid gap-2 min-[400px]:grid-cols-2">
          {joiningChoices.map(({ value, title, hint }) => (
            <label
              key={value}
              className="cursor-pointer rounded-lg border border-field px-3 py-2 has-checked:border-ink has-checked:bg-cab has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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

      <Field
        label="Cab fare in ₹ (optional)"
        name="fare"
        hint="Your best guess for the whole cab. Everyone sees it as an estimate."
        inputMode="numeric"
        value={fare}
        onChange={(event) => change({ fare: event.target.value })}
        problem={problems.fare}
      />

      <div role="alert" className={`font-medium empty:hidden ${refusal?.requestsToWithdraw ? "" : "text-danger"}`}>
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
              <Link key={id} href={groupPath(id)} className="inline-block py-2 text-ink underline underline-offset-4">
                Open your group
              </Link>
            ))}
          </p>
        )}
      </div>
      {refusal?.requestsToWithdraw ? (
        // Pressing Enter twice must not agree to something that nobody has read yet. So this is another button,
        // and the form itself never agrees.
        <button key="agree" ref={showAll} type="button" onClick={agree} className={buttonStyles.primary}>
          Start my group anyway
        </button>
      ) : (
        <button key="start" type="submit" disabled={!isReady} aria-disabled={isBusy} className={buttonStyles.primary}>
          {isBusy ? "Starting your group…" : "Start group"}
        </button>
      )}
    </form>
  );
}
