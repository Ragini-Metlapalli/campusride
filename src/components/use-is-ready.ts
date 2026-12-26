import { useSyncExternalStore } from "react";

/**
 * Whether the code of the page has loaded. On a slow phone, a form is visible before that. Its button
 * has to wait, because pressing it would only reload the page and lose what was typed.
 */
export function useIsReady() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
