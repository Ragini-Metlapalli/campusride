import type { TripDraft } from "@/rules/trip-address";
import { Field, Problem } from "./field";

type Departure = TripDraft["departure"];

/** The date and the time of a trip. They have one message, because it is mostly about both. */
export function DepartureFields({
  value,
  onChange,
  dates,
  problem,
}: {
  value: Departure;
  onChange: (value: Departure) => void;
  /** The first and the last day that can be chosen. */
  dates: { first: string; last: string };
  problem?: string;
}) {
  // An empty field is the one that is wrong. If both are filled in, it is the moment they mean.
  const isIncomplete = !value.date || !value.time;
  const mark = (part: string) =>
    problem && !(isIncomplete && part) ? { "aria-invalid": true, "aria-describedby": "departure-problem" } : {};
  return (
    <div className="grid gap-1.5">
      <div className="grid gap-3 min-[400px]:grid-cols-2">
        <Field
          label="Date"
          name="date"
          type="date"
          {...mark(value.date)}
          min={dates.first}
          max={dates.last}
          value={value.date}
          onChange={(event) => onChange({ ...value, date: event.target.value })}
        />
        <Field
          label="Time"
          name="time"
          type="time"
          {...mark(value.time)}
          value={value.time}
          onChange={(event) => onChange({ ...value, time: event.target.value })}
        />
      </div>
      <Problem id="departure-problem">{problem}</Problem>
    </div>
  );
}
