import { z } from "zod";
import { settings } from "@/settings";
import { hasLetters, isReadable } from "./text";

/** A point on the map, in degrees. */
export type Point = { latitude: number; longitude: number };

/** The end of a trip that is not the campus. */
export type Place = Point & { name: string };

const { campus, search, text, group } = settings;
const earthRadiusKm = 6371;

/**
 * Where a point lies on a flat web map, in km. Such a map shows everything a little larger than it
 * is, and more so further from the equator. "scale" says how much larger.
 */
function onMap({ latitude, longitude }: Point) {
  const radians = Math.PI / 180;
  return {
    x: earthRadiusKm * longitude * radians,
    y: earthRadiusKm * Math.asinh(Math.tan(latitude * radians)),
    scale: 1 / Math.cos(latitude * radians),
  };
}

export function distanceKm(from: Point, to: Point) {
  const [a, b] = [onMap(from), onMap(to)];
  return Math.hypot(a.x - b.x, a.y - b.y) / ((a.scale + b.scale) / 2);
}

/**
 * Whether a pin is still at a place, so that it can be called like it. That is half the search distance. So two
 * students who both go to "the airport" find each other, wherever each of them has put the pin (REQ-3).
 */
export const isAt = (place: Point, pin: Point) => distanceKm(place, pin) <= search.distanceKm / 2;

/** Nobody sets a pin more precisely than this. */
export const isMoved = (km: number) => km >= 0.05;

/** For example "300 m" or "1.2 km". */
export function formatDistance(km: number) {
  const metres = Math.round(km * 20) * 50;
  return metres < 1000 ? `${metres} m` : `${Number(km.toFixed(km < 10 ? 1 : 0))} km`;
}

export type Circle = { x: number; y: number; radius: number };

/** The search distance around a place, as a circle on the map. The database stores it with every membership (DEC-19). */
export function searchCircle(place: Point): Circle {
  const { x, y, scale } = onMap(place);
  return { x, y, radius: search.distanceKm * scale };
}

/**
 * Compares two circles exactly as the database does, including the millimetre that it allows for
 * rounding. Otherwise the two could disagree about places right at the limit.
 */
export function circlesOverlap(a: Circle, b: Circle) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= a.radius + b.radius + 1e-6;
}

const noPlace = "Choose a place from the list, or set the pin on the map.";
const noCampusPoint = "Set the campus pin on the map.";
export const byCampus = `That’s right by campus. Choose a place more than ${campus.areaKm} km away.`;

const point = (message: string) => ({
  latitude: z.number(message).min(-85, message).max(85, message),
  longitude: z.number(message).min(-180, message).max(180, message),
});

/** Any point on the map. */
export const pointInput = z.object(point(noPlace), noPlace);

/** The place at the other end of the trip, as a form or a request sends it. */
export const placeInput = z
  .object(
    {
      ...point(noPlace),
      name: z
        .string(noPlace)
        .trim()
        .min(1, "Give this place a name.")
        .max(text.maxPlaceName, `Use a name with up to ${text.maxPlaceName} characters.`)
        .refine(isReadable, "This name has characters that can’t be shown. Try typing it again.")
        .refine(hasLetters, "Give this place a name."),
    },
    noPlace,
  )
  .refine((place) => !isOnCampus(place), { error: byCampus })
  .refine((place) => distanceKm(place, campus) <= group.furthestPlaceKm, {
    error: `That’s too far away. Choose a place within ${group.furthestPlaceKm} km of campus.`,
  });

/** The exact spot at the campus end of the trip. */
export const campusPointInput = z.object(point(noCampusPoint), noCampusPoint).refine(isOnCampus, {
  error: `Keep the campus pin within ${campus.areaKm} km of campus.`,
});

export function isOnCampus(point: Point) {
  return distanceKm(point, campus) <= campus.areaKm;
}
