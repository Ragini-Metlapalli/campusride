import { expect, test } from "vitest";
import { distanceKm, formatDistance } from "@/rules/places";
import { fromIndianTime, hour } from "@/rules/time";
import { campusNote, dayOfResult, fitsSearch, isSameJourney, rankResults, reasonsFor, type Trip } from "@/rules/trips";
import { airport, campus, moved, sampleTrip, withSpaces } from "./sample-trips";

const wanted = sampleTrip();
const group = (changes: Parameters<typeof sampleTrip>[0] = {}, members = 2, createdAt = new Date(0)) => ({
  ...sampleTrip(changes),
  members,
  createdAt,
});

test("the distance between two places is the one on a globe", () => {
  // The usual formula for a globe, which the code does not use, because the database cannot compare it.
  const onGlobe = (a: typeof airport, b: typeof airport) => {
    const radians = Math.PI / 180;
    const [north, east] = [b.latitude - a.latitude, b.longitude - a.longitude].map((degrees) => Math.sin((degrees * radians) / 2) ** 2);
    return 2 * 6371 * Math.asin(Math.sqrt(north! + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * east!));
  };
  for (let count = 0; count < 10_000; count++) {
    const from = { name: "", latitude: 8 + Math.random() * 26, longitude: 69 + Math.random() * 27 };
    const to = moved(from, { north: Math.random() * 10 - 5, east: Math.random() * 10 - 5 });
    expect(Math.abs(distanceKm(from, to) - onGlobe(from, to))).toBeLessThan(0.001);
  }
});

test("TEST-17: results are ordered by time and distance, and each says why it is there", () => {
  const groups = [
    group({ minutesLater: 90 }),
    group({ minutesLater: 40 }),
    group({ minutesLater: 10, place: moved(airport, { east: 1 }), campusPoint: moved(campus, { north: 0.3 }) }),
    group({ minutesLater: -10 }),
  ];
  // The third one is 10 minutes and 1.3 km away, which counts as 29.5 minutes.
  const { close, other } = rankResults(groups, wanted);
  expect(close).toEqual([groups[3], groups[2], groups[1], groups[0]]);
  expect(other).toEqual([]);
  expect(close.map((each) => reasonsFor(each, wanted))).toEqual([
    { time: "Leaves 10 minutes before your time" },
    { time: "Leaves 10 minutes after your time", place: "1 km from where you’re going" },
    { time: "Leaves 40 minutes after your time" },
    { time: "Leaves 1 hour 30 minutes after your time" },
  ]);
  expect(close.map(campusNote)).toEqual([undefined, "300 m from campus", undefined, undefined]);
});

test("TEST-20: a result on another day stands out, and says Today or Tomorrow if it is", () => {
  const at = (day: number, time: string) => fromIndianTime(`2027-01-${day}`, time);
  const now = at(15, "18:00");
  const day = (departsAt: Date, wantedAt: Date) => {
    const { text, isOtherDay } = dayOfResult(departsAt, wantedAt, now);
    return [withSpaces(text), isOtherDay];
  };
  expect(day(at(20, "22:00"), at(20, "23:45"))).toEqual(["Wed 20 Jan", false]);
  expect(day(at(21, "00:30"), at(20, "23:45"))).toEqual(["Next day, Thu 21 Jan", true]);
  expect(day(at(20, "23:45"), at(21, "00:30"))).toEqual(["Day before, Wed 20 Jan", true]);
  expect(day(at(16, "00:30"), at(15, "23:45"))).toEqual(["Tomorrow, Sat 16 Jan", true]);
  expect(day(at(15, "23:45"), at(16, "00:30"))).toEqual(["Today, Fri 15 Jan", true]);
});

test("the distance on campus counts as much as the one at the other end", () => {
  // 10 minutes and 1.9 km count as 38.5 minutes, so the group that leaves 30 minutes later fits better.
  const [atTheEdge, later] = [group({ minutesLater: 10, campusPoint: moved(campus, { north: 1.9 }) }), group({ minutesLater: 30 })];
  expect(rankResults([atTheEdge, later], wanted).close).toEqual([later, atTheEdge]);
});

test("on the way to campus, the pickup is at the place", () => {
  const toCampus = { direction: "to_campus" } as const;
  const found = group({ ...toCampus, place: moved(airport, { north: 1.5 }) });
  expect(reasonsFor(found, sampleTrip(toCampus))).toEqual({
    time: "Leaves exactly at your time",
    place: "1.5 km from where you’re starting",
  });
});

test("with the same score, the group with more members comes first, and then the older one", () => {
  const [young, old, full] = [group({}, 2, new Date(2)), group({}, 2, new Date(1)), group({}, 3, new Date(3))];
  expect(rankResults([young, old, full], wanted).close).toEqual([full, old, young]);
});

test("TEST-18: a group in the other direction does not fit", () => {
  expect(fitsSearch(group({ direction: "to_campus" }), wanted)).toBe(false);
});

test("TEST-19: a place 1.9 km away fits, one 2.1 km away does not", () => {
  for (const { north, east } of [{ north: 1, east: 0 }, { north: 0, east: -1 }, { north: 0.6, east: 0.8 }]) {
    const place = (km: number) => moved(airport, { north: north * km, east: east * km });
    expect(fitsSearch(group({ place: place(1.9) }), wanted)).toBe(true);
    expect(fitsSearch(group({ place: place(2.1) }), wanted)).toBe(false);
  }
});

test("TEST-20 and TEST-21: only the time between two trips counts, not the date", () => {
  // 11:45 pm and 12:30 am the next day.
  const nextDay = group({ minutesLater: 45 });
  const [early, late, tooLate] = [group({ minutesLater: -470 }), group({ minutesLater: 470 }), group({ minutesLater: 490 })];
  const [threeHours, more] = [group({ minutesLater: 180 }), group({ minutesLater: 181 })];
  const { close, other } = rankResults([early, late, tooLate, nextDay, threeHours, more], wanted);
  expect(close).toEqual([nextDay, threeHours]);
  expect(other).toEqual([more, early, late]);
});

test("TEST-38 and TEST-39: groups that one search can find are the same journey, and others are not", () => {
  const same = (changes: Parameters<typeof sampleTrip>[0]) => isSameJourney(sampleTrip(), sampleTrip(changes));
  expect(same({ place: moved(airport, { north: 3.8 }), minutesLater: 15 * 60 })).toBe(true);
  expect(same({ minutesLater: -16 * 60 })).toBe(true);
  expect(same({ minutesLater: 16 * 60 + 10 })).toBe(false);
  expect(same({ place: moved(airport, { east: 4.2 }) })).toBe(false);
  expect(same({ direction: "to_campus" })).toBe(false);
  // The campus end is not compared.
  expect(same({ campusPoint: moved(campus, { north: 1.9 }) })).toBe(true);
});

test("DEC-4: two groups that fit one search are always the same journey, also at the very edge and far from campus", () => {
  const gaps: Trip[][] = [];
  for (let count = 0; count < 50_000; count++) {
    const place = { name: "", latitude: 8 + Math.random() * 26, longitude: 69 + Math.random() * 27 };
    const search = sampleTrip({ place });
    const angle = Math.random() * 2 * Math.PI;
    // On opposite sides of the search, in distance and in time, as far away as it can still find them.
    const found = [1, -1].map((side) => {
      const at = new Date(search.departsAt.getTime() + side * 8 * hour);
      const away = (km: number) => moved(place, { north: side * km * Math.sin(angle), east: side * km * Math.cos(angle) });
      return [2.0002, 2.0001, 2, 1.9999, 1.9998]
        .map((km) => sampleTrip({ place: away(km), departsAt: at }))
        .find((trip) => fitsSearch(trip, search))!;
    });
    if (!isSameJourney(found[0]!, found[1]!)) gaps.push(found);
  }
  expect(gaps).toEqual([]);
});

test("distances are rounded the way people say them", () => {
  expect([0.07, 0.31, 0.98, 1.24, 39.8].map(formatDistance)).toEqual(["50 m", "300 m", "1 km", "1.2 km", "40 km"]);
});
