import { useEffect, useState } from "react";
import { noConnection, serverProblem } from "@/messages";
import { findCommonPlaces } from "@/rules/common-places";
import { searchText, type Suggestion } from "@/rules/place-search";
import { distanceKm } from "@/rules/places";
import { settings } from "@/settings";
import { afterPause } from "./after-pause";

/** "message" says what is going on when there are no places to show. */
type Answer = { places: Suggestion[]; message?: string };
type Suggestions = Answer & { isSearching?: boolean; isFromServer?: boolean };

/** Apart from the common places, which are all shown if they fit. */
const atMost = settings.placeSearch.maxSuggestions;

/**
 * The places that fit the typed text. The common ones appear at once. After a short pause in typing,
 * the server is asked as well, and what else it finds is added below them.
 */
export function useSuggestions(typed: string): Suggestions {
  const [answer, setAnswer] = useState<{ text: string } & Answer>();

  const common = findCommonPlaces(typed);
  const search = searchText.safeParse(typed);
  const text = common.length < atMost && search.success ? search.data : null;

  useEffect(() => {
    if (!text) return;
    return afterPause(async (signal) => {
      const newAnswer = await askServer(text, signal);
      if (!signal.aborted) setAnswer({ text, ...newAnswer });
    });
  }, [text]);

  // An answer to an earlier text is out of date.
  const found = answer && answer.text === text ? answer : undefined;
  const isKnown = (place: Suggestion) => common.some((known) => distanceKm(known, place) < 0.5);
  const others = found?.places.filter((place) => !isKnown(place)) ?? [];

  if (common.length + others.length > 0) {
    const places = [...common, ...others].slice(0, Math.max(atMost, common.length));
    return { places, isFromServer: others.length > 0 };
  }
  if (!text) return { places: [], message: "Keep typing…" };
  if (!found) return { places: [], message: "Searching…", isSearching: true };
  return { places: [], message: found.message };
}

async function askServer(text: string, signal: AbortSignal): Promise<Answer> {
  const response = await fetch(`/api/places?${new URLSearchParams({ text })}`, { signal }).catch(() => null);
  if (!response) return { places: [], message: noConnection };

  const body = await response.json().catch(() => null);
  if (!response.ok || !body) return { places: [], message: body?.message ?? serverProblem };
  const nothing = body.message ?? "We couldn’t find that. Try another name, or set the pin on the map.";
  return { places: body.places, message: body.places.length === 0 ? nothing : undefined };
}
