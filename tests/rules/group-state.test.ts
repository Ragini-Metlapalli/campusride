import { expect, test } from "vitest";
import { groupState, share } from "@/rules/groups";
import { hour, minute } from "@/rules/time";
import { sampleTrip } from "./sample-trips";

const { departsAt } = sampleTrip();
const at = (hoursBeforeDeparture: number, members = 2) =>
  groupState({ departsAt, seats: 4, members }, new Date(departsAt.getTime() - hoursBeforeDeparture * hour));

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

test("TEST-12: 24 hours after departure, the phone numbers are hidden again", () => {
  for (const members of [2, 4]) {
    expect(at(-24 + minute / hour, members).showsNumbers).toBe(true);
    expect(at(-24, members).showsNumbers).toBe(false);
  }
});

test("TEST-74: everyone's share of the fare is rounded up", () => {
  expect(share(1200, 4)).toBe("₹300");
  expect(share(1000, 3)).toBe("₹334");
  expect(share(50_000, 1)).toBe("₹50,000");
});
