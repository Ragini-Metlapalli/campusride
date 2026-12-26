import type { Place, Point } from "@/rules/places";
import { fromIndianTime, minute } from "@/rules/time";
import { campusCentre } from "@/rules/trip-address";
import type { Trip } from "@/rules/trips";

export const campus = campusCentre;
export const airport: Place = { name: "Kempegowda International Airport", latitude: 13.1989, longitude: 77.7068 };

/** The same place or point, this many km further north and east. */
export function moved<Where extends Point>(from: Where, { north = 0, east = 0 }: { north?: number; east?: number }): Where {
  const kmPerDegree = (6371 * Math.PI) / 180;
  return {
    ...from,
    latitude: from.latitude + north / kmPerDegree,
    longitude: from.longitude + east / (kmPerDegree * Math.cos((from.latitude * Math.PI) / 180)),
  };
}

/** A trip from campus to the airport at 11:45 pm, apart from what is changed. */
export function sampleTrip({ minutesLater = 0, ...changes }: Partial<Trip> & { minutesLater?: number } = {}): Trip {
  const departsAt = new Date(fromIndianTime("2027-01-15", "23:45").getTime() + minutesLater * minute);
  return { direction: "from_campus", place: airport, campusPoint: campus, departsAt, ...changes };
}

/** With ordinary spaces. The ones within a date or a time keep it on one line. */
export const withSpaces = (text: string) => text.replaceAll("\u00a0", " ");
