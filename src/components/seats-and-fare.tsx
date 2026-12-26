import { settings } from "@/settings";
import { choiceStyle } from "./button-styles";
import { Field, Problem } from "./field";

const { minSeats, maxSeats } = settings.group;
const seatChoices = Array.from({ length: maxSeats - minSeats + 1 }, (_, index) => minSeats + index);

/** How many people the ride has room for, in the form for a new group and in the one for changes. */
export function SeatChoice({
  value,
  fewest = minSeats,
  onChange,
  problem,
}: {
  value: number;
  /** How many people are in the ride already. Fewer seats than that cannot be chosen. */
  fewest?: number;
  onChange: (seats: number) => void;
  problem?: string;
}) {
  return (
    <fieldset>
      <legend className="font-medium">Seats, including yours</legend>
      <div className="mt-1.5 flex gap-2">
        {seatChoices.filter((choice) => choice >= fewest).map((choice) => (
          <label
            key={choice}
            className={`${choiceStyle} flex size-11 items-center justify-center font-semibold`}
          >
            <input
              type="radio"
              name="seats"
              value={choice}
              checked={value === choice}
              onChange={() => onChange(choice)}
              className="sr-only"
            />
            {choice}
          </label>
        ))}
      </div>
      <Problem>{problem}</Problem>
    </fieldset>
  );
}

export function FareField({ value, onChange, problem }: { value: string; onChange: (fare: string) => void; problem?: string }) {
  return (
    <Field
      label="Total fare in ₹ (optional)"
      name="fare"
      hint="Your best guess for the whole ride. Everyone sees it as an estimate."
      inputMode="numeric"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      problem={problem}
    />
  );
}

/** "₹1,200" is fine too. Anything else that is not a number stays text, so that the check can refuse it. */
export function readFare(entered: string) {
  const amount = entered.replace(/[₹,\s]/g, "");
  return /^\d+$/.test(amount) ? Number(amount) : amount || null;
}
