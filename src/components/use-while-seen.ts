import { useOffline } from "next/offline";
import { useEffect, useEffectEvent } from "react";

const everySeconds = 10;
const forMinutes = 10;

/** Whether something that was asked for at this moment will probably never arrive. */
export const hasGotLost = (askedAt: number) => Date.now() - askedAt > 60_000;

/**
 * Calls "ask" every ten seconds while someone is looking at the page and has a connection (DEC-23). It
 * stops after some time without a sign of life, and asks at once when they come back. Otherwise a
 * forgotten tab would keep the database awake for days. "signal" ends a question that nobody needs any
 * more, for example because they have gone to another page.
 */
export function useWhileSeen(ask: (signal: AbortSignal) => Promise<void>) {
  const isOffline = useOffline();
  const askNow = useEffectEvent(ask);

  useEffect(() => {
    if (isOffline) return;
    const stop = new AbortController();
    let askedAt = 0;
    let lastSeen = Date.now();
    let wasHidden = document.hidden;
    const isAsleep = () => wasHidden || Date.now() - lastSeen > forMinutes * 60_000;

    async function askUnlessAsleep() {
      // On a slow connection, the last answer can still be on its way.
      if (isAsleep() || !hasGotLost(askedAt)) return;
      askedAt = Date.now();
      await askNow(stop.signal);
      askedAt = 0;
    }
    function wake() {
      const wasAsleep = isAsleep();
      wasHidden = document.hidden;
      lastSeen = Date.now();
      if (wasAsleep) void askUnlessAsleep();
    }

    const timer = setInterval(askUnlessAsleep, everySeconds * 1000);
    const signs = ["visibilitychange", "pointerdown", "pointermove", "keydown", "scroll"];
    for (const sign of signs) document.addEventListener(sign, wake, { passive: true });
    return () => {
      stop.abort();
      clearInterval(timer);
      for (const sign of signs) document.removeEventListener(sign, wake);
    };
  }, [isOffline]);
}
