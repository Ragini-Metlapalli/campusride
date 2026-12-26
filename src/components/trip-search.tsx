"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type SubmitEvent } from "react";
import { SEARCH_PATH } from "@/rules/paths";
import { problemsOf, type Problems } from "@/rules/problems";
import { editPath, readTrip, withTrip, type TripDraft } from "@/rules/trip-address";
import { directions, tripInput, type Direction } from "@/rules/trips";
import { buttonStyles } from "./button-styles";
import { CampusEnd } from "./campus-end";
import { Field, Problem } from "./field";
import { PlaceField } from "./place-field";
import { useDraft } from "./use-draft";
import { useEarlyInput } from "./use-early-input";
import { useIsReady } from "./use-is-ready";
import { useProblems } from "./use-problems";

const directionNames: Record<Direction, string> = { from_campus: "From campus", to_campus: "To campus" };

/**
 * The form for a search: where and when. It leads to the same page again, with the trip in its address.
 * It also starts with the trip in the address, so that Back and reloading bring back what was entered.
 */
export function TripSearch({
  userId,
  isAboveResults = false,
  firstProblems = {},
  dates,
  now,
}: {
  userId: string;
  /** Whether the form is folded up above the results of its trip. Otherwise, it is a page of its own. */
  isAboveResults?: boolean;
  firstProblems?: Problems;
  /** The first and the last day that can be chosen. */
  dates: { first: string; last: string };
  /** The clock of the server, because the one of the device can be wrong. */
  now: number;
}) {
  const address = useSearchParams();
  const [trip, setTrip] = useState(() => {
    const { departure, ...rest } = readTrip(Object.fromEntries(address));
    return { ...rest, departure: { ...departure, date: departure.date || dates.first } };
  });
  const [isChanged, setIsChanged] = useState(false);
  const { form, problems, show, clear } = useProblems(firstProblems);
  const [isBusy, startSearch] = useTransition();
  const isReady = useIsReady();
  const router = useRouter();

  const { direction, place, campusPoint, departure } = trip;
  const isFromCampus = direction === "from_campus";
  // An empty field is the one that is wrong. If both are filled in, it is the moment they mean.
  const isIncomplete = !departure.date || !departure.time;
  const mark = (value: string) =>
    problems.departure && !(isIncomplete && value) ? { "aria-invalid": true, "aria-describedby": "departure-problem" } : {};

  function change(changes: Partial<TripDraft>) {
    setTrip((before) => ({ ...before, ...changes }));
    setIsChanged(true);
    for (const field of Object.keys(changes)) clear(field);
  }

  // For this address, because a link such as "Change" leads to the form with a trip of its own. The form above
  // the results remembers nothing. It always belongs to the results.
  const draftName = isAboveResults ? undefined : `${userId} ${SEARCH_PATH}?${address}`;
  const forgetDraft = useDraft(draftName, isChanged ? trip : undefined, (draft) => {
    setTrip(draft);
    show({});
  });
  useEarlyInput(form, ({ direction, date, time }) => {
    setTrip((before) => ({
      ...before,
      direction: directions.find((each) => each === direction) ?? before.direction,
      departure: { date: date ?? before.departure.date, time: time ?? before.departure.time },
    }));
    setIsChanged(true);
  });

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const { error } = tripInput(new Date(now)).safeParse(trip);
    show(error ? problemsOf(error) : {});
    if (error) return;

    const results = withTrip(SEARCH_PATH, trip);
    if (!isAboveResults) {
      // So that Back leads to the form as it is now, and not to an empty one.
      window.history.replaceState(null, "", editPath(trip));
      forgetDraft();
      setIsChanged(false);
    } else if (results === withTrip(SEARCH_PATH, readTrip(Object.fromEntries(address)))) {
      // Nothing has changed, so the results below the form are the answer already. The focus brings them into view.
      const fold = form.current!.closest("details")!;
      fold.open = false;
      fold.querySelector("summary")!.focus();
      return;
    }
    startSearch(() => router.push(results));
  }

  // In the order of the trip. With their keys, both keep what was entered when they swap places.
  const ends = [
    <CampusEnd key="campus" label={isFromCampus ? "From" : "To"} value={campusPoint} />,
    <PlaceField
      key="place"
      draftName={draftName && `${draftName} place`}
      label={isFromCampus ? "Where to?" : "Where from?"}
      value={place}
      onChange={(newPlace) => change({ place: newPlace })}
      problem={problems.place}
    />,
  ];

  return (
    <form ref={form} noValidate autoComplete="off" onSubmit={submit} className="grid gap-5">
      <fieldset>
        <legend className="sr-only">Which way are you going?</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-line p-1">
          {directions.map((each) => (
            <label
              key={each}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center font-semibold has-checked:bg-cab has-checked:outline-2 has-checked:outline-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
            >
              <input
                type="radio"
                name="direction"
                value={each}
                checked={direction === each}
                onChange={() => change({ direction: each })}
                className="sr-only"
              />
              {directionNames[each]}
            </label>
          ))}
        </div>
      </fieldset>

      {isFromCampus ? ends : ends.toReversed()}

      <div className="grid gap-1.5">
        <div className="grid gap-3 min-[400px]:grid-cols-2">
          <Field
            label="Date"
            name="date"
            type="date"
            {...mark(departure.date)}
            min={dates.first}
            max={dates.last}
            value={departure.date}
            onChange={(event) => change({ departure: { ...departure, date: event.target.value } })}
          />
          <Field
            label="Time"
            name="time"
            type="time"
            {...mark(departure.time)}
            value={departure.time}
            onChange={(event) => change({ departure: { ...departure, time: event.target.value } })}
          />
        </div>
        <Problem id="departure-problem">{problems.departure}</Problem>
      </div>

      <button type="submit" disabled={!isReady || isBusy} className={buttonStyles.primary}>
        {isBusy ? "Searching…" : "Find groups"}
      </button>
    </form>
  );
}
