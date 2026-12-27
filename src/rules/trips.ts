import { z } from "zod";
import { settings } from "@/settings";
import {
  campusPointInput,
  circlesOverlap,
  distanceKm,
  formatDistance,
  placeInput,
  searchCircle,
  type Place,
  type Point,
} from "./places";
import {
  calendarDaysBetween,
  formatDate,
  formatDay,
  formatDuration,
  fromIndianTime,
  hour,
  minute,
  toIndianTime,
} from "./time";

export const directions = ["from_campus", "to_campus"] as const;
export type Direction = (typeof directions)[number];

/** What a student searches for, and what every group has. */
export type Trip = {
  direction: Direction;
  place: Place;
  /** The exact spot at the campus end. */
  campusPoint: Point;
  departsAt: Date;
};

/** Where a trip starts and where it ends, in words. */
export function endsOf({ direction, place }: Pick<Trip, "direction" | "place">) {
  const ends = [settings.campus.name, place.name] as const;
  return direction === "from_campus" ? { from: ends[0], to: ends[1] } : { from: ends[1], to: ends[0] };
}

const { search } = settings;

const timeBetween = (a: Trip, b: Trip) => Math.abs(a.departsAt.getTime() - b.departsAt.getTime());

/** Whether a search finds a group (REQ-4). */
export function fitsSearch(group: Trip, wanted: Trip) {
  return (
    group.direction === wanted.direction &&
    distanceKm(group.place, wanted.place) <= search.distanceKm &&
    timeBetween(group, wanted) <= search.hours * hour
  );
}

/** The times that a student can search for to find a group that leaves at "departsAt". */
export function searchPeriod(departsAt: Date) {
  return {
    from: new Date(departsAt.getTime() - search.hours * hour),
    to: new Date(departsAt.getTime() + search.hours * hour),
  };
}

/**
 * Whether two groups are the same journey (REQ-8), which means that one search could find both. So
 * they can be at most twice the search distance and twice the search time apart (DEC-4). The
 * database compares the same circles and periods, and refuses a second seat (DEC-19).
 */
export function isSameJourney(a: Trip, b: Trip) {
  const [first, second] = [searchPeriod(a.departsAt), searchPeriod(b.departsAt)];
  return (
    a.direction === b.direction &&
    circlesOverlap(searchCircle(a.place), searchCircle(b.place)) &&
    first.from <= second.to &&
    second.from <= first.to
  );
}

/** The lower, the better: the minutes between the two times, and each km counts like some more (REQ-4). */
function score(group: Trip, wanted: Trip) {
  const km = distanceKm(group.place, wanted.place) + distanceKm(group.campusPoint, wanted.campusPoint);
  return timeBetween(group, wanted) / minute + km * search.minutesPerKm;
}

/** The groups that fit a search, best first. Those that leave much earlier or later are "other". */
export function rankResults<Group extends Trip & { members: number; createdAt: Date }>(groups: Group[], wanted: Trip) {
  const ranked = groups
    .filter((group) => fitsSearch(group, wanted))
    .sort(
      (a, b) =>
        score(a, wanted) - score(b, wanted) ||
        b.members - a.members ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    );
  const isClose = (group: Group) => timeBetween(group, wanted) <= search.closeMatchHours * hour;
  return { close: ranked.filter(isClose), other: ranked.filter((group) => !isClose(group)) };
}

/** How far from the campus itself a group meets or stops, in words. Nothing if that is where it is. */
export function campusNote({ campusPoint }: Pick<Trip, "campusPoint">) {
  return away(distanceKm(campusPoint, settings.campus), "campus");
}

/** Why a group is in the results, in words. */
export function reasonsFor(group: Trip, wanted: Trip) {
  const difference = group.departsAt.getTime() - wanted.departsAt.getTime();
  const time =
    difference === 0
      ? "Leaves exactly at your time"
      : `Leaves ${formatDuration(Math.abs(difference))} ${difference > 0 ? "after" : "before"} your time`;

  const isFromCampus = group.direction === "from_campus";
  return {
    time,
    place: away(distanceKm(group.place, wanted.place), isFromCampus ? "where you’re going" : "where you’re starting"),
  };
}

/**
 * The day of a result, in words. A search late in the evening also finds groups after midnight, so the
 * page has to make another day stand out (REQ-4).
 */
export function dayOfResult(departsAt: Date, wantedAt: Date, now: Date) {
  const days = calendarDaysBetween(wantedAt, departsAt);
  // "Today" and "Tomorrow" are clearer than "Next day".
  const isSoon = calendarDaysBetween(now, departsAt) <= 1;
  const relation = days > 0 ? "Next day" : "Day before";
  return {
    text: days === 0 || isSoon ? formatDay(departsAt, now) : `${relation}, ${formatDate(departsAt)}`,
    isOtherDay: days !== 0,
  };
}

/** Nothing if it is the same spot, because nobody sets a pin more precisely than this. */
function away(km: number, from: string) {
  return km < 0.05 ? undefined : `${formatDistance(km)} from ${from}`;
}

/** The end of the last day that can be chosen, so that a form can offer that day as a whole. */
export function furthestDeparture(now: Date) {
  const lastDay = new Date(`${toIndianTime(now).date}T00:00:00Z`);
  const dayOfMonth = lastDay.getUTCDate();
  lastDay.setUTCMonth(lastDay.getUTCMonth() + settings.group.furthestDepartureMonths);
  // Six months after 31 August would be 31 February, which JavaScript turns into 3 March.
  if (lastDay.getUTCDate() !== dayOfMonth) lastDay.setUTCDate(0);
  return fromIndianTime(lastDay.toISOString().slice(0, 10), "23:59");
}

/** The first and the last day that a form offers, the way date fields need them. */
export function daysToChoose(now: Date) {
  return { first: toIndianTime(now).date, last: toIndianTime(furthestDeparture(now)).date };
}

const noDate = "Choose a date.";
const noTime = "Choose a time.";

/**
 * The date and the time as a form or a request sends them. The result is the moment they mean. It has to
 * be later than "earliest".
 */
export function departureInput(now: Date, earliest = now) {
  return z
    .object({ date: z.iso.date(noDate), time: z.iso.time({ precision: -1, error: noTime }) }, "Choose a date and a time.")
    .transform(({ date, time }) => fromIndianTime(date, time))
    .refine((departsAt) => departsAt > earliest, "That time has already passed. Choose a later one.")
    .refine(
      (departsAt) => departsAt <= furthestDeparture(now),
      `Choose a date within the next ${settings.group.furthestDepartureMonths} months.`,
    );
}

/** What a student enters to search. "now" is the clock of the server, because others can be wrong (REQ-21). */
export function tripInput(now: Date, earliest?: Date) {
  return z.object(tripFields(now, earliest), "Tell us where and when you’re going.").transform(toTrip);
}

export function tripFields(now: Date, earliest?: Date) {
  return {
    direction: z.enum(directions, "Choose a direction."),
    place: placeInput,
    campusPoint: campusPointInput,
    departure: departureInput(now, earliest),
  };
}

export function toTrip<Fields extends { departure: Date }>({ departure, ...rest }: Fields) {
  return { ...rest, departsAt: departure };
}
