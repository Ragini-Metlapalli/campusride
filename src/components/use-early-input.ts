import { useEffect, useEffectEvent, type RefObject } from "react";

/**
 * On a slow phone, someone can be filling in a form before its code has loaded. This hands over what they
 * have changed until then, by the names of the fields. Otherwise, the form would forget it. A form that also
 * uses "useDraft" calls that first, because this here is newer.
 */
export function useEarlyInput(form: RefObject<HTMLFormElement | null>, takeOver: (early: Partial<Record<string, string>>) => void) {
  const start = useEffectEvent(() => {
    const early = [...form.current!.elements]
      .filter((element) => element instanceof HTMLInputElement)
      .filter((input) => input.value !== input.defaultValue || (input.checked && !input.defaultChecked));
    if (early.length > 0) takeOver(Object.fromEntries(early.map(({ name, value }) => [name, value])));
  });
  useEffect(() => start(), []);
}
