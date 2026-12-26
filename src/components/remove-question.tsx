"use client";

import { useState, type ComponentProps } from "react";
import { groupPath } from "@/rules/paths";
import { ActionButton } from "./action-button";
import { buttonStyles, choiceStyle } from "./button-styles";
import { Question } from "./question";
import { useIsReady } from "./use-is-ready";

/**
 * Whom to remove: first choose, then one button. So no button of one person can ever end up in the place of
 * another one. Nobody is chosen in advance, unless there is only one.
 */
export function RemoveQuestion({
  groupId,
  others,
  ...question
}: { groupId: string; others: { id: string; name: string }[] } & Pick<ComponentProps<typeof Question>, "trip" | "now">) {
  const only = others.length === 1 ? others[0] : undefined;
  const [chosen, setChosen] = useState(only);
  // Before that, the browser would mark a choice that nothing here has heard of.
  const isReady = useIsReady();
  return (
    <Question
      {...question}
      title={only ? `Remove ${only.name}?` : "Remove someone"}
      lines={[`${only ? "They" : "The person you remove"} can’t join this ride again. Everyone in the ride will be notified.`]}
      keep={only ? "Keep them in" : "Keep everyone"}
      backTo={groupPath(groupId)}
      action={
        <ActionButton
          address={`/api/groups/${groupId}/remove`}
          body={{ member: chosen?.id }}
          isPossible={chosen !== undefined}
          isChoice
          leadsTo={groupPath(groupId)}
          style={`${buttonStyles.danger} px-2!`}
          whileBusy="Removing…"
        >
          Remove<span className="sr-only"> {chosen?.name ?? "someone"}</span>
        </ActionButton>
      }
    >
      {!only && (
        <fieldset disabled={!isReady} className="mt-5">
          <legend className="font-medium">Who do you want to remove?</legend>
          <div className="mt-1.5 grid gap-2">
            {others.map((person) => (
              <label
                key={person.id}
                className={`${choiceStyle} flex min-h-11 items-center px-3 py-2 font-semibold`}
              >
                <input
                  type="radio"
                  name="member"
                  checked={chosen?.id === person.id}
                  onChange={() => setChosen(person)}
                  className="sr-only"
                />
                <span className="min-w-0 wrap-anywhere">{person.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </Question>
  );
}
