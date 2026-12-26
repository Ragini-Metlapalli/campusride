import { expect, test } from "vitest";
import { campusCentre, draftOf, readTrip, withTrip } from "@/rules/trip-address";
import { tripInput } from "@/rules/trips";
import { airport, campus, moved, sampleTrip } from "./sample-trips";

const now = new Date(sampleTrip().departsAt.getTime() - 60 * 60_000);
const paramsOf = (address: string) => Object.fromEntries(new URL(address, "http://localhost").searchParams);

test.each([
  ["from campus", sampleTrip()],
  ["to campus", sampleTrip({ direction: "to_campus" })],
  ["with a name full of special characters", sampleTrip({ place: { ...airport, name: "Gate 2 & 3 + parking, “T1” = ಟರ್ಮಿನಲ್?" } })],
])("a trip %s survives the way through an address", (_, trip) => {
  const seen = tripInput(now).parse(readTrip(paramsOf(withTrip("/search", draftOf(trip)))));
  expect(seen).toMatchObject({ direction: trip.direction, departsAt: trip.departsAt, place: { name: trip.place.name } });
  // Within 10 cm.
  expect(seen.place.latitude).toBeCloseTo(trip.place.latitude, 5);
  expect(seen.place.longitude).toBeCloseTo(trip.place.longitude, 5);
});

test("a search counts from the centre of the campus, wherever a group meets there", () => {
  const group = sampleTrip({ campusPoint: moved(campus, { north: 0.4, east: -0.2 }) });
  expect(readTrip(paramsOf(withTrip("/search", draftOf(group)))).campusPoint).toEqual(campusCentre);
});

test("an address holds only what is needed, and a missing place stays missing", () => {
  expect(withTrip("/search", draftOf(sampleTrip()))).toBe(
    "/search?direction=from_campus&place=Kempegowda+International+Airport&at=13.1989%2C77.7068&date=2027-01-15&time=23%3A45",
  );
  const empty = { direction: "from_campus", place: null, campusPoint: campusCentre, departure: { date: "", time: "" } } as const;
  expect(readTrip(paramsOf(withTrip("/search", empty)))).toEqual(empty);
  expect(readTrip({})).toEqual(empty);
});

test.each([
  { at: "13.1989" },
  { at: "north,east" },
  { at: "13.1989,77.7068,5" },
  { at: "1e3,77" },
  { at: ["13.1989,77.7068", "0,0"], place: undefined },
  { at: "999,999", place: "Nowhere" },
  { direction: ["to_campus", "x"], at: "NaN,NaN" },
])("a broken address %j is refused like a form that is not filled in", (params) => {
  const seen = tripInput(now).safeParse(readTrip({ ...paramsOf(withTrip("/", draftOf(sampleTrip()))), ...params }));
  expect(seen.success).toBe(false);
});
