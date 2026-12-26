"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode, type SubmitEvent } from "react";
import { groupInput } from "@/rules/groups";
import { groupPath } from "@/rules/paths";
import { problemsOf } from "@/rules/problems";
import { editPath, type TripDraft } from "@/rules/trip-address";
import { settings } from "@/settings";
import { buttonStyles } from "./button-styles";
import { CampusEnd } from "./campus-end";
import { Field, Problem } from "./field";
import { send } from "./send";
import { useEarlyInput } from "./use-early-input";
import { useIsReady } from "./use-is-ready";
import { useProblems } from "./use-problems";

const { minSeats, maxSeats } = settings.group;
const seatChoices = Array.from({ length: maxSeats - minSeats + 1 }, (_, index) => minSeats + index);

/** What a new group needs besides the trip that the student searched for. The children show that trip. */
export function GroupForm({ trip, now, children }: { trip: TripDraft; now: number; children: ReactNode }) {
  const [campusPoint, setCampusPoint] = useState(trip.campusPoint);
  const [seats, setSeats] = useState(4);
  const [fare, setFare] = useState("");
  const { form, problems, show, clear } = useProblems();
  const [refusal, setRefusal] = useState<{ message: string; yourGroups?: string[] }>();
  const [isBusy, startCreating] = useTransition();
  const isReady = useIsReady();
  const router = useRouter();

  useEarlyInput(form, (read) => {
    setSeats(Number(read("seats")));
    setFare(read("fare"));
  });

  // The trip itself is changed in the search, so what is wrong with it is said next to the button.
  const problemOfTrip = problems.place ?? problems.departure;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // "₹1,200" is fine too. Anything else that is not a number stays text, so that the check can refuse it.
    const amount = fare.replace(/[₹,\s]/g, "");
    const values = { ...trip, campusPoint, seats, fare: /^\d+$/.test(amount) ? Number(amount) : amount || null };
    const { error } = groupInput(new Date(now)).safeParse(values);
    show(error ? problemsOf(error) : {});
    setRefusal(undefined);
    if (error) return;

    startCreating(async () => {
      const { ok, answer } = await send("/api/groups", values);
      if (ok) {
        return startCreating(() => {
          router.push(groupPath(answer.id!));
          // So that Back does not lead to results that still offer to start this group.
          router.refresh();
        });
      }
      show(answer.problems ?? {});
      setRefusal(answer);
    });
  }

  return (
    <form ref={form} noValidate onSubmit={submit} className="grid gap-5">
      <div className="border-b border-line pb-5">{children}</div>

      <div className="grid gap-1.5">
        <CampusEnd
          label={trip.direction === "from_campus" ? "Where do you meet?" : "Where does the cab stop?"}
          value={campusPoint}
          onChange={setCampusPoint}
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
                onChange={() => setSeats(choice)}
                className="sr-only"
              />
              {choice}
            </label>
          ))}
        </div>
        <Problem>{problems.seats}</Problem>
      </fieldset>

      <Field
        label="Cab fare in ₹ (optional)"
        name="fare"
        hint="Your best guess for the whole cab. Everyone sees it as an estimate."
        inputMode="numeric"
        value={fare}
        onChange={(event) => {
          setFare(event.target.value);
          clear("fare");
        }}
        problem={problems.fare}
      />

      <div role="alert" className="font-medium text-danger empty:hidden">
        {problemOfTrip && (
          <>
            {problemOfTrip}{" "}
            <Link href={editPath(trip)} className="inline-block py-2 text-ink underline underline-offset-4">
              Change the trip
            </Link>
          </>
        )}
        {refusal && !problemOfTrip && (
          <>
            {refusal.message}{" "}
            {refusal.yourGroups?.map((id) => (
              <Link key={id} href={groupPath(id)} className="inline-block py-2 text-ink underline underline-offset-4">
                Open your group
              </Link>
            ))}
          </>
        )}
      </div>
      <button type="submit" disabled={!isReady || isBusy} className={buttonStyles.primary}>
        {isBusy ? "Starting your group…" : "Start group"}
      </button>
    </form>
  );
}
