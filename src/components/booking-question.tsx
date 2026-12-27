"use client";

import { useState, type ComponentProps } from "react";
import { bookingLabels, type BookingStatus } from "@/rules/groups";
import { groupPath } from "@/rules/paths";
import { ActionButton } from "./action-button";
import { buttonStyles, choiceStyle } from "./button-styles";
import { Question } from "./question";
import { useIsReady } from "./use-is-ready";

/**
 * How far the booking is. First choose, then one button. Each choice says what it means, because starting to
 * book closes the group and shows everyone's phone number.
 */
export function BookingQuestion({
  groupId,
  current,
  wouldOpen,
  isAlone,
  waiting,
  ...question
}: {
  groupId: string;
  current: BookingStatus;
  /** Whether others could join again without a booking. */
  wouldOpen: boolean;
  isAlone: boolean;
  /** Who still waits for an answer, for example "Rohan Mehta and Priya Nair". */
  waiting?: string;
} & Pick<ComponentProps<typeof Question>, "trip" | "now">) {
  const [chosen, setChosen] = useState(current);
  // Before that, the browser would mark a choice that nothing here has heard of.
  const isReady = useIsReady();
  // Nobody can join a ride that is full or about to leave anyway.
  const closed = wouldOpen ? "New people can’t join." : undefined;
  const choices: { value: BookingStatus; hint?: string }[] = [
    { value: "not_booked", hint: wouldOpen ? "New people can join." : undefined },
    { value: "booking", hint: closed },
    { value: "booked", hint: closed },
  ];
  const closesRequests = waiting && current === "not_booked" && chosen !== "not_booked";
  return (
    <Question
      {...question}
      title="Update booking status"
      lines={[
        `Book a cab or an auto in any app, then update the status here.${isAlone ? "" : " Everyone in the ride will be notified."}`,
        // In a ride that is full, being booked, or about to leave, they can already.
        ...(wouldOpen && current === "not_booked" ? ["When booking starts, everyone in the ride can call or message each other."] : []),
      ]}
      keep="Back"
      backTo={groupPath(groupId)}
      action={
        <ActionButton
          address={`/api/groups/${groupId}/booking`}
          body={{ booking: chosen }}
          isPossible={chosen !== current}
          isChoice
          leadsTo={groupPath(groupId)}
          style={`${buttonStyles.primary} px-2!`}
          whileBusy="Saving…"
        >
          Save
        </ActionButton>
      }
    >
      <fieldset disabled={!isReady} className="mt-5">
        <legend className="sr-only">Booking status</legend>
        <div className="grid gap-2">
          {choices.map(({ value, hint }) => (
            <label
              key={value}
              className={`${choiceStyle} px-3 py-2`}
            >
              <input type="radio" name="booking" checked={chosen === value} onChange={() => setChosen(value)} className="sr-only" />
              <span className="block font-semibold">{bookingLabels[value]}</span>
              {hint && <span className="block text-sm">{hint}</span>}
            </label>
          ))}
        </div>
      </fieldset>
      {/* It keeps its room, so that the buttons do not move when someone chooses. The element around the text is always
          there, or a screen reader would miss it. */}
      {waiting && (
        <p role="status" className="mt-4">
          <span className={closesRequests ? "" : "invisible"}>
            {waiting} asked to join. Once booking starts, they can’t join any more, and they’ll be notified.
          </span>
        </p>
      )}
    </Question>
  );
}
