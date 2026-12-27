import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { env } from "@/env";
import type { Spot, Suggestion } from "@/rules/place-search";
import { distanceKm, isOnCampus, placeInput, type Point } from "@/rules/places";
import { isReadable } from "@/rules/text";
import { settings } from "@/settings";
import { reasonOf } from "./reason-of";

const { campus, group, text, placeSearch } = settings;
const optional = z.string().nullish();

/** What Geoapify says about a place, as far as it is needed here. */
const geoapifyPlace = z.object({
  lat: z.number(),
  lon: z.number(),
  name: optional,
  address_line1: optional,
  street: optional,
  suburb: optional,
  city: optional,
  state: optional,
  /** From 0 to 1, for places that are known well beyond their street, such as an airport. */
  rank: z.object({ importance: z.number().nullish() }).nullish(),
});
type GeoapifyPlace = z.infer<typeof geoapifyPlace>;
const geoapifyAnswer = z.object({ results: z.array(geoapifyPlace) });

/**
 * The places that match the text, the best ones first, or nothing if the place search is not
 * available. Places that nobody could choose are left out. If none is left, "isByCampus" says whether
 * something was found right by campus, as for "electronic city". This is the only file that asks the
 * service, Geoapify, which uses data from OpenStreetMap. Another service only has to give the same
 * answer (DEC-15), and to be named in place-list.tsx instead.
 *
 * How the question is asked matters, so it is asked in three ways at once. One answer is enough.
 * - "search" finds the airport for "airport", but it needs whole words.
 * - "autocomplete" continues what someone is typing, but only finds names that start with it. For
 *   "airport", that is "Airport Metro Depot".
 * - If nobody says what kind of place is wanted, "autocomplete" may decide for one. For "majestic",
 *   that is a suburb of Chennai, and nothing else. So it is also asked for "amenity" only, which means
 *   everything that has a name of its own, such as the station.
 */
export async function searchPlaces(typed: string) {
  const ask = askWithin(4_000, typed);
  const questions = [ask("search"), ask("autocomplete"), ask("autocomplete", { type: "amenity" })];
  const tooLate = Promise.any(questions).then(aLittleMoreTime);
  const answers = await Promise.all(questions.map((question) => Promise.race([question, tooLate]).catch(report)));
  if (answers.every((answer) => !answer)) return null;
  const found = answers.flatMap((answer) => answer ?? []);
  const places = toSuggestions(found);
  const isByCampus = places.length === 0 && found.some(({ lat, lon }) => isOnCampus({ latitude: lat, longitude: lon }));
  return { places, isByCampus };
}

/**
 * What is at a point on the map, for a pin that someone has moved. "isDown" means that the service did not answer, and
 * without a "spot", it knows nothing there.
 */
export async function findSpot({ latitude, longitude }: Point): Promise<{ spot: Spot | null; isDown?: boolean }> {
  const question = { lat: String(latitude), lon: String(longitude), limit: "1" };
  const answer = await askGeoapify("reverse", question, AbortSignal.timeout(2_500)).catch(report);
  if (!answer) return { spot: null, isDown: true };
  return { spot: answer[0] ? toSpot(answer[0]) : null };
}

function toSpot({ name, street, suburb, city }: GeoapifyPlace): Spot {
  const [landmark = "", road = "", area = "", town = ""] = [name, street, suburb, city].map(tidy).map((part) => (isReadable(part) ? part : ""));
  // The road and the area, or the area and the town. More would not fit into the field of a phone.
  const parts = [...new Set([road, area, town])].filter(Boolean).slice(0, 2);
  const address = parts.join(", ");
  return { landmark, road, address: (address.length > text.maxPlaceName ? parts[0] : address) || landmark };
}

/** Once there is an answer, nobody should wait long for the others, which only add to it. */
async function aLittleMoreTime(): Promise<never> {
  await wait(1_500);
  throw new Error("Another question was answered first, and this one took much longer.");
}

/** Writes one line to the log. The key is part of the address that was asked, and must not get there with an error. */
function report(error: unknown) {
  console.error(`A question to the place search failed: ${reasonOf(error).replaceAll(env.GEOAPIFY_API_KEY, "[key]")}`);
}

/** All questions about one text share this time, so that nobody waits longer. */
function askWithin(milliseconds: number, typed: string) {
  const signal = AbortSignal.timeout(milliseconds);
  const here = `${campus.longitude},${campus.latitude}`;

  return (kind: "search" | "autocomplete", more: Record<string, string> = {}) => {
    const question = {
      text: typed,
      filter: `circle:${here},${group.furthestPlaceKm * 1000}`,
      bias: `proximity:${here}`,
      // Far more than are shown. With only ten, the airport is not even among the answers for "airport".
      limit: "20",
      ...more,
    };
    return askGeoapify(kind, question, signal);
  };
}

async function askGeoapify(kind: "search" | "autocomplete" | "reverse", question: Record<string, string>, signal: AbortSignal) {
  const params = new URLSearchParams({ ...question, format: "json", lang: "en", apiKey: env.GEOAPIFY_API_KEY });
  const response = await fetch(`https://api.geoapify.com/v1/geocode/${kind}?${params}`, { signal });
  if (!response.ok) throw new Error(`Geoapify answered with ${response.status}.`);

  const answer = geoapifyAnswer.safeParse(await response.json());
  if (!answer.success) throw new Error("Geoapify’s answer has an unknown form.");
  return answer.data.results;
}

function toSuggestions(found: GeoapifyPlace[]) {
  const suggestions: Suggestion[] = [];
  for (const place of found.toSorted((a, b) => remoteness(a) - remoteness(b))) {
    const suggestion = toSuggestion(place);
    // The same thing is often there twice, for example as a building and as a bus stop.
    const isRepeated = suggestions.some((other) => other.name === suggestion?.name && distanceKm(other, suggestion) < 1);
    if (suggestion && !isRepeated) suggestions.push(suggestion);
  }
  return suggestions.slice(0, placeSearch.maxSuggestions);
}

/**
 * How far away a place is, in km, but the most important ones, such as an airport, count as up to
 * 200 km closer. In a trial with 32 typical searches of students, this order and the questions above
 * put the right place first in 27 cases. "autocomplete" alone, in its own order, did so in 19.
 */
function remoteness({ lat, lon, rank }: GeoapifyPlace) {
  return distanceKm(campus, { latitude: lat, longitude: lon }) - 200 * (rank?.importance ?? 0);
}

/** Nothing if nobody could choose it anyway, for example because it is on campus. */
function toSuggestion(found: GeoapifyPlace): Suggestion | null {
  const place = placeInput.safeParse({
    name: tidy(found.name || found.address_line1),
    latitude: found.lat,
    longitude: found.lon,
  });
  if (!place.success) return null;

  const { street, suburb, city, state } = found;
  const [road, area, town, region] = [street, suburb, city, state].map(tidy).map((part) => (part === place.data.name ? "" : part));
  // Not more than this, because a phone cuts off what does not fit on one line, and that would be the town.
  const address = new Set([road || area, town, region].filter(Boolean));
  return { ...place.data, address: [...address].join(", ") };
}

/** Text that can be shown to everyone: no invisible characters, single spaces, and not too long. */
function tidy(name: string | null | undefined) {
  return (name ?? "")
    .replace(/(?![\u200c\u200d])\p{DI}/gu, "")
    .slice(0, text.maxPlaceName)
    .replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S}\u200c\u200d]+/gu, " ")
    .trim();
}
