import { useEffect, useEffectEvent } from "react";
import type { Spot } from "@/rules/place-search";
import type { Point } from "@/rules/places";
import { writePoint } from "@/rules/trip-address";
import { afterPause } from "./after-pause";

/**
 * Asks the server what is at this point, as long as there is one. "onAnswer" gets null if nobody knows a name for it,
 * or if there is no answer. An answer to an earlier point is ignored.
 */
export function useSpot(point: Point | undefined, onAnswer: (spot: Spot | null) => void) {
  const answer = useEffectEvent(onAnswer);

  useEffect(() => {
    if (!point) return;
    return afterPause(async (signal) => {
      const spot = await askServer(point, signal);
      if (!signal.aborted) answer(spot);
    });
  }, [point]);
}

async function askServer(point: Point, signal: AbortSignal): Promise<Spot | null> {
  const response = await fetch(`/api/places/spot?${new URLSearchParams({ at: writePoint(point) })}`, { signal }).catch(() => null);
  const body = response?.ok ? await response.json().catch(() => null) : null;
  return body?.spot ?? null;
}
