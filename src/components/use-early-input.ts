import { useEffect, useEffectEvent, type RefObject } from "react";

/**
 * On a slow phone, someone can be filling in a form before its code has loaded. This hands over what they
 * have entered until then. Otherwise, the form would forget it.
 */
export function useEarlyInput(form: RefObject<HTMLFormElement | null>, takeOver: (read: (name: string) => string) => void) {
  const start = useEffectEvent(() => {
    const entered = new FormData(form.current!);
    takeOver((name) => String(entered.get(name) ?? ""));
  });
  useEffect(() => start(), []);
}
