"use client";

import { useOffline } from "next/offline";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useTransition } from "react";

const everySeconds = 10;
const forMinutes = 10;

/**
 * Keeps a page with seats up to date while someone is looking at it, so that they see others join
 * (DEC-23). Only what has changed is drawn again, so nothing flickers or jumps. While there is no
 * connection, or the site has a problem, the page simply stays as it is. A page that is a form must not
 * have it, because an update could throw away what someone is entering.
 *
 * It stops after some time without a sign of life, and goes on as soon as they come back. Otherwise a
 * forgotten tab would keep the database awake for days.
 */
export function KeepFresh() {
  const router = useRouter();
  const isOffline = useOffline();
  const [isUpdating, startUpdate] = useTransition();
  const lastUpdate = useRef(0);

  const update = useEffectEvent(() => {
    // On a very slow connection, the last update can still be on its way, and another one would hold up
    // everything else on the page. After a minute, it has probably got lost.
    if (isUpdating && Date.now() - lastUpdate.current < 60_000) return;
    lastUpdate.current = Date.now();
    startUpdate(() => router.refresh());
  });

  useEffect(() => {
    if (isOffline) return;
    let hasLeft = false;
    let lastSeen = Date.now();
    let wasHidden = document.hidden;
    const isAsleep = () => wasHidden || Date.now() - lastSeen > forMinutes * 60_000;

    async function refresh() {
      if (isAsleep()) return;
      const answer = await fetch("/api/alive").catch(() => null);
      // Someone who has signed out in another tab gets a 401. Then the refresh leads to the sign-in page.
      if (answer && answer.status < 500 && !hasLeft) update();
    }
    function wake() {
      const wasAsleep = isAsleep();
      wasHidden = document.hidden;
      lastSeen = Date.now();
      if (wasAsleep) void refresh();
    }

    const timer = setInterval(refresh, everySeconds * 1000);
    const signs = ["visibilitychange", "pointerdown", "pointermove", "keydown", "scroll"];
    for (const sign of signs) document.addEventListener(sign, wake, { passive: true });
    return () => {
      hasLeft = true;
      clearInterval(timer);
      for (const sign of signs) document.removeEventListener(sign, wake);
    };
  }, [isOffline]);
  return null;
}
