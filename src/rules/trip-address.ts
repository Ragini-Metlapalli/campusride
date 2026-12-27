import { settings } from "@/settings";
import { SEARCH_PATH } from "./paths";
import type { Point } from "./places";
import { toIndianTime } from "./time";
import type { Trip } from "./trips";

/*
 * A search is part of the address of its page, so that Back, reloading, and links to a search work.
 * For example: ?direction=from_campus&place=Airport&at=13.1989,77.7068&date=2026-12-27&time=23:45
 */

/** What a form for a trip holds. Until everything is filled in, some of it is missing. */
export type TripDraft = {
  direction: Trip["direction"];
  place: Trip["place"] | null;
  campusPoint: Point;
  departure: { date: string; time: string };
};

type Params = Record<string, string | string[] | undefined>;

export const campusCentre: Point = { latitude: settings.campus.latitude, longitude: settings.campus.longitude };

export function draftOf({ departsAt, ...trip }: Trip): TripDraft {
  return { ...trip, departure: toIndianTime(departsAt) };
}

/** Adds a trip to the address of a page, such as the search. */
export function withTrip(path: string, { direction, place, departure }: Pick<TripDraft, "direction" | "place" | "departure">) {
  const params = new URLSearchParams({ direction });
  if (place) {
    params.set("place", place.name);
    params.set("at", writePoint(place));
  }
  params.set("date", departure.date);
  params.set("time", departure.time);
  return `${path}?${params}`;
}

/** The search with its form open, to change a trip. */
export function editPath(trip: TripDraft) {
  return `${withTrip(SEARCH_PATH, trip)}&change=1`;
}

/**
 * The opposite. Anyone can write anything in an address, so tripInput still has to check the result.
 * A search always counts from the centre of the campus. Only an organiser chooses the exact spot there.
 */
export function readTrip(params: Params): TripDraft {
  const read = (name: string) => [params[name]].flat()[0] ?? "";
  const at = readPoint(read("at"));
  return {
    direction: read("direction") === "to_campus" ? "to_campus" : "from_campus",
    place: at && { name: read("place"), ...at },
    campusPoint: campusCentre,
    departure: { date: read("date"), time: read("time") },
  };
}

/** Six decimals are about 10 cm, which is more precise than any pin. */
export function writePoint({ latitude, longitude }: Point) {
  return [latitude, longitude].map((degrees) => Number(degrees.toFixed(6))).join(",");
}

export function readPoint(text: string): Point | null {
  const [, latitude, longitude] = /^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(text) ?? [];
  return latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : null;
}
