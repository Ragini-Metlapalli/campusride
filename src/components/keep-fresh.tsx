"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { hasGotLost, useWhileSeen } from "./use-while-seen";

/**
 * Keeps a page with seats up to date while someone is looking at it, so that they see others join
 * (DEC-23). Only what has changed is drawn again, so nothing flickers or jumps. While there is no
 * connection, or the site has a problem, the page simply stays as it is. A page that is a form must not
 * have it, because an update could throw away what someone is entering.
 */
export function KeepFresh() {
  const router = useRouter();
  const [isUpdating, startUpdate] = useTransition();
  const lastUpdate = useRef(0);

  useWhileSeen(async (signal) => {
    // On a very slow connection, another update would hold up everything else on the page.
    if (isUpdating && !hasGotLost(lastUpdate.current)) return;
    const answer = await fetch("/api/alive", { signal }).catch(() => null);
    // Someone whose session has ended gets a 401. Then the refresh leads to the sign-in page.
    if (!answer || answer.status >= 500) return;
    lastUpdate.current = Date.now();
    startUpdate(() => router.refresh());
  });
  return null;
}
