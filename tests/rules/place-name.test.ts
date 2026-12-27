import { expect, test } from "vitest";
import { findCommonPlaces } from "@/rules/common-places";
import { nameAfterMove, originOf, type Spot } from "@/rules/place-search";
import { distanceKm, isAt, type Place, type Point } from "@/rules/places";
import { fitsSearch, type Trip } from "@/rules/trips";
import { settings } from "@/settings";

/* The name and the pin of a place always belong together (REQ-3). */

const airport: Place = findCommonPlaces("airport")[0]!;
/** A point this many km to the north, and to the east. */
const away = ({ latitude, longitude }: Point, north: number, east = 0): Point => ({
  latitude: latitude + north / 111.195,
  longitude: longitude + east / (111.195 * Math.cos((latitude * Math.PI) / 180)),
});
const terminal: Spot = { landmark: "Terminal 2", road: "KIAL T2 Entry Road", address: "KIAL T2 Entry Road, Anneshvara" };
/** What the airport is called after its pin was moved to this point. */
const moved = (point: Point, spot?: Partial<Spot>) => nameAfterMove(originOf(airport), point, { ...terminal, ...spot });

test("at the airport, the name stays, and what is next to the pin stands in front of it", () => {
  expect(moved(away(airport, 0.3, 0.6))).toBe("Terminal 2, Kempegowda International Airport");
  expect(moved(away(airport, 0.3), { landmark: "" })).toBe("KIAL T2 Entry Road, Kempegowda International Airport");
  // One letter says nothing.
  expect(moved(away(airport, 0.3), { landmark: "B" })).toBe("KIAL T2 Entry Road, Kempegowda International Airport");
  expect(moved(away(airport, 0.3), { landmark: "", road: "" })).toBe(airport.name);
});

test("the landmark next to the pin can be the place itself, also under another name, and that says nothing new", () => {
  for (const landmark of [airport.name, "Bangalore Airport", "KEMPEGOWDA airport metro"]) {
    expect(moved(away(airport, 0.12), { landmark }), landmark).toBe("KIAL T2 Entry Road, Kempegowda International Airport");
    expect(moved(away(airport, 0.12), { landmark, road: "" }), landmark).toBe(airport.name);
  }
});

test("back where it was, the place has its own name again", () => {
  expect(moved(airport)).toBe(airport.name);
  expect(moved(away(airport, 0.03))).toBe(airport.name);
});

test("further away, the place is called like the road there, and never like the airport", () => {
  expect(moved(away(airport, 9.6, -18.6))).toBe("KIAL T2 Entry Road, Anneshvara");
  expect(moved(away(airport, 1.05))).toBe("KIAL T2 Entry Road, Anneshvara");
  expect(moved(away(airport, 0.95))).toBe("Terminal 2, Kempegowda International Airport");
});

test("until somebody knows the spot, the name says how far away it is, which is always true", () => {
  const rename = (place: Place, km: number) => nameAfterMove(originOf(place), away(place, km), null);
  expect(rename(airport, 0.5)).toBe(airport.name);
  expect(rename(airport, 5)).toBe("5 km from Kempegowda International Airport");
  expect(rename({ name: "100 Feet Road, Indiranagar", latitude: 12.97, longitude: 77.64 }, 0.9)).toBe("900 m from 100 Feet Road, Indiranagar");
  // Such a name does not pile up when the ride is edited again.
  const saved = { name: "5 km from Kempegowda International Airport", ...away(airport, 5) };
  expect(originOf(saved)).toEqual({ place: airport, isKnown: true });
  expect(nameAfterMove(originOf(saved), away(airport, 7), null)).toBe("7 km from Kempegowda International Airport");
  expect(nameAfterMove(originOf(saved), airport, null)).toBe(airport.name);
  expect(rename({ name: "5 km from Phoenix Marketcity", latitude: 12.97, longitude: 77.64 }, 3)).toBe("");
  expect(rename({ name: "P".repeat(95), latitude: 12.97, longitude: 77.64 }, 3)).toBe("");
});

test("a name never gets longer than it may be, and never collects more than one landmark", () => {
  expect(moved(away(airport, 0.3), { landmark: "T".repeat(90) })).toBe(airport.name);
  // For example when a ride is edited for the second time.
  const saved = { name: "Terminal 2, Kempegowda International Airport", ...away(airport, 0.3, 0.6) };
  expect(originOf(saved)).toEqual({ place: airport, isKnown: true });
  const pin = away(airport, -0.5);
  expect(nameAfterMove(originOf(saved), pin, { ...terminal, landmark: "Gate 3" })).toBe("Gate 3, Kempegowda International Airport");
});

test("when a ride is edited, the name follows the pin for every other place as well", () => {
  const spot = { landmark: "Gate 3", road: "Whitefield Road", address: "Whitefield Road, Mahadevapura" };
  const at = { latitude: 12.9973, longitude: 77.6963 };
  const rename = (name: string, km: number, found: Spot | null = spot) => nameAfterMove(originOf({ name, ...at }), away(at, km), found);
  expect(rename("Phoenix Marketcity", 0.5)).toBe("Gate 3, Phoenix Marketcity");
  expect(rename("Phoenix Marketcity", 1.5)).toBe("Whitefield Road, Mahadevapura");
  // An address only belongs to the spot where the pin was.
  expect(rename("100 Feet Road, Indiranagar", 0.02)).toBe("100 Feet Road, Indiranagar");
  expect(rename("100 Feet Road, Indiranagar", 0.9)).toBe("Whitefield Road, Mahadevapura");
});

test("a place whose name only ends like a common one is not mistaken for it", () => {
  const madiwala = findCommonPlaces("madiwala")[0]!;
  const hotel = { name: `Hotel Park, ${madiwala.name}`, ...away(madiwala, 5) };
  expect(originOf(hotel).place).toEqual(hotel);
  expect(originOf({ ...hotel, ...away(madiwala, 0.5) }).place).toEqual(madiwala);
  // With the same name, it is meant to be that place, wherever its pin is, and however someone writes it.
  expect(originOf({ name: ` ${madiwala.name.toUpperCase()} `, ...away(madiwala, 21) }).place).toEqual(madiwala);
  expect(originOf({ name: madiwala.name, ...away(madiwala, 21) }).place).toEqual(madiwala);
});

test("two students who both go to the airport find each other, wherever each of them has put the pin", () => {
  const trip = (place: Point): Trip => ({
    direction: "from_campus",
    place: { ...place, name: airport.name },
    campusPoint: settings.campus,
    departsAt: new Date("2027-01-20T18:00:00Z"),
  });
  let count = 0;
  for (let round = 0; round < 20_000; round++) {
    const [one, other] = [0, 1].map(() => {
      const [angle, km] = [Math.random() * 2 * Math.PI, Math.random() * 1.2];
      return away(airport, km * Math.sin(angle), km * Math.cos(angle));
    }) as [Point, Point];
    if (!isAt(airport, one) || !isAt(airport, other)) continue;
    count++;
    expect(fitsSearch(trip(one), trip(other)), `${distanceKm(one, other)} km apart`).toBe(true);
  }
  expect(count).toBeGreaterThan(10_000);
});
