import { useEffect, useEffectEvent } from "react";

/**
 * Remembers what someone has entered in a form, so that it is still there when they come back, for example
 * from a look at their notifications. The browser keeps it until the tab is closed or they sign out. "name"
 * says which form it is, and whose, because someone else may sign in without a sign-out before that. A part
 * of a form can have a draft of its own, with a name that starts with the one of the form and a space.
 * Without a name, nothing is remembered. "entered" is undefined as long as nothing has been changed. Returns
 * a function that forgets the draft and those of its parts, for when the form has done its work.
 */
export function useDraft<Draft extends object>(
  name: string | undefined,
  entered: Draft | undefined,
  takeOver: (draft: Draft) => void,
) {
  const start = useEffectEvent(() => {
    const draft = name && tryStorage((storage): Draft | null => JSON.parse(storage.getItem(name) ?? "null"));
    if (draft) takeOver(draft);
  });
  useEffect(() => start(), []);

  const text = entered && JSON.stringify(entered);
  useEffect(() => {
    if (name && text) tryStorage((storage) => storage.setItem(name, text));
  }, [name, text]);

  return () =>
    tryStorage((storage) => {
      for (const key of Object.keys(storage)) if (key === name || key.startsWith(`${name} `)) storage.removeItem(key);
    });
}

/** For signing out. What someone was planning is not left in a browser that others may use as well. */
export function forgetAllDrafts() {
  tryStorage((storage) => storage.clear());
}

/** Some browsers forbid it, depending on their settings. Then nothing is remembered. */
function tryStorage<Result>(action: (storage: Storage) => Result) {
  try {
    return action(window.sessionStorage);
  } catch {
    return undefined;
  }
}
