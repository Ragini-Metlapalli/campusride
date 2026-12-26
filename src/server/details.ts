import { createHash } from "node:crypto";
import type { Trip } from "@/rules/trips";

/**
 * Everything about a group that a student decides by, as one short text to compare (DEC-17). The seats and the
 * organiser are part of it, because they decide who gets to see the student's name, number, or email. The text goes
 * to the browser and back, so it is a fingerprint that does not give away the account of the organiser (REQ-20).
 */
export function detailsOf(group: Trip & { fare: number | null; seats: number; organiserId: string }) {
  const { departsAt, place, campusPoint, fare, seats, organiserId } = group;
  const details = [
    departsAt.getTime(),
    place.name,
    place.latitude,
    place.longitude,
    campusPoint.latitude,
    campusPoint.longitude,
    fare,
    seats,
    organiserId,
  ];
  return createHash("sha256").update(JSON.stringify(details)).digest("base64url");
}
