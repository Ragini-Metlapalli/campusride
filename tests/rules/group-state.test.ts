import { expect, test } from "vitest";
import { groupState, shareOf, type BookingStatus } from "@/rules/groups";
import { hour, minute } from "@/rules/time";
import { detailsOf } from "@/server/details";
import { sampleTrip } from "./sample-trips";

const { departsAt } = sampleTrip();
const at = (hoursBeforeDeparture: number, members = 2, status: "active" | "cancelled" = "active", booking: BookingStatus = "not_booked") =>
  groupState({ status, booking, departsAt, seats: 4, members }, new Date(departsAt.getTime() - hoursBeforeDeparture * hour));

test("TEST-66: a group closes by itself an hour before it leaves, and then shows the phone numbers", () => {
  expect(at(1 + minute / hour)).toMatchObject({ hasClosed: false, isAccepting: true, showsNumbers: false });
  expect(at(1)).toMatchObject({ hasClosed: true, isAccepting: false, showsNumbers: true, hasDeparted: false });
});

test("at its departure, a group is finished", () => {
  expect(at(minute / hour).hasDeparted).toBe(false);
  expect(at(0)).toMatchObject({ hasDeparted: true, isAccepting: false });
});

test("TEST-25: a full group takes nobody else, and shows the phone numbers", () => {
  expect(at(48, 3)).toMatchObject({ seatsLeft: 1, isFull: false, isAccepting: true, showsNumbers: false });
  expect(at(48, 4)).toMatchObject({ seatsLeft: 0, isFull: true, isAccepting: false, showsNumbers: true });
});

test("a booking closes a group with free seats, and shows the phone numbers. A cancellation counts more", () => {
  for (const booking of ["booking", "booked"] as const) {
    expect(at(48, 2, "active", booking)).toMatchObject({ isBooking: true, isAccepting: false, isFull: false, showsNumbers: true });
    expect(at(48, 2, "cancelled", booking)).toMatchObject({ isAccepting: false, showsNumbers: false });
  }
});

test("a cancelled group takes nobody, and never shows phone numbers", () => {
  for (const [hours, members] of [[48, 2], [48, 4], [0.5, 2], [-1, 2]] as const) {
    expect(at(hours, members, "cancelled")).toMatchObject({ isActive: false, isAccepting: false, showsNumbers: false });
  }
});

test("TEST-12: 24 hours after departure, the phone numbers are hidden again", () => {
  for (const members of [2, 4]) {
    expect(at(-24 + minute / hour, members).showsNumbers).toBe(true);
    expect(at(-24, members).showsNumbers).toBe(false);
  }
});

test("TEST-74: everyone's share of the fare is rounded up, and counts only those who are in or could still get in", () => {
  const read = (fare: number, members: number, who: "member" | "could get in" | "neither") => {
    const { people, before, amount, after } = shareOf(fare, members, { isMember: who === "member", couldGetIn: who === "could get in" });
    return [before + amount + after, people];
  };
  expect(read(1200, 4, "member")).toEqual(["Your share: about ₹300", 4]);
  expect(read(1000, 2, "could get in")).toEqual(["Your share: about ₹334", 3]);
  expect(read(1000, 2, "neither")).toEqual(["About ₹500 each", 2]);
  expect(read(50_000, 1, "member")).toEqual(["Your share: about ₹50,000", 1]);
  expect(read(50_000, 1, "neither")).toEqual(["About ₹50,000", 1]);
});

test("DEC-17: every detail that a student decides by counts as changed", () => {
  const { place, campusPoint } = sampleTrip();
  const changes = [
    {},
    { departsAt: new Date(departsAt.getTime() + minute) },
    { place: { ...place, name: "Terminal 2" } },
    { place: { ...place, latitude: 13 } },
    { place: { ...place, longitude: 77 } },
    { campusPoint: { ...campusPoint, latitude: 13 } },
    { campusPoint: { ...campusPoint, longitude: 77 } },
    { fare: null },
    { seats: 5 },
    { organiserId: "rohan" },
  ];
  const texts = changes.map((change) => detailsOf({ ...sampleTrip(), fare: 1200, seats: 4, organiserId: "priya", ...change }));
  expect(new Set(texts).size).toBe(changes.length);
  // It goes to the browser, so it must not give away whose account it is (REQ-20).
  for (const text of texts) expect(text).not.toMatch(/priya|rohan/);
});
