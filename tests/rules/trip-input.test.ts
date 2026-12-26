import { afterEach, expect, test, vi } from "vitest";
import { groupInput } from "@/rules/groups";
import { problemsOf } from "@/rules/problems";
import {
  calendarDaysBetween,
  formatDate,
  formatDay,
  formatDuration,
  formatLongDay,
  formatTime,
  fromIndianTime,
  nightOf,
  toIndianTime,
} from "@/rules/time";
import { daysToChoose, furthestDeparture, tripInput } from "@/rules/trips";
import { airport, campus, moved, withSpaces } from "./sample-trips";

afterEach(() => vi.unstubAllEnvs());

const now = fromIndianTime("2027-01-15", "18:00");
const trip = {
  direction: "from_campus",
  place: airport,
  campusPoint: campus,
  departure: { date: "2027-01-15", time: "23:45" },
};
const group = { ...trip, seats: 4, fare: 1200 };

function problems(input: ReturnType<typeof tripInput> | ReturnType<typeof groupInput>, values: unknown) {
  const result = input.safeParse(values);
  return result.success ? {} : problemsOf(result.error);
}

test("a trip that is filled in correctly is accepted, and anything else that is sent along is dropped", () => {
  const { departure, ...rest } = trip;
  expect(tripInput(now).parse({ ...trip, seats: 3, isAdmin: true })).toEqual({
    ...rest,
    departsAt: fromIndianTime(departure.date, departure.time),
  });
  expect(groupInput(now).parse({ ...group, organiserId: "someone-else" })).toMatchObject({ seats: 4, fare: 1200 });
  expect(groupInput(now).parse({ ...group, fare: undefined }).fare).toBeUndefined();
});

test.each([
  ["a time in the past", { departure: { date: "2027-01-15", time: "17:59" } }, "departure", "already passed"],
  ["a date that does not exist", { departure: { date: "2027-02-30", time: "10:00" } }, "departure", "Choose a date."],
  ["a time that does not exist", { departure: { date: "2027-01-16", time: "24:30" } }, "departure", "Choose a time."],
  ["no date and time", { departure: undefined }, "departure", "Choose a date and a time."],
  ["a departure a year ahead", { departure: { date: "2028-01-15", time: "10:00" } }, "departure", "within the next 6 months"],
  ["a place 600 km away", { place: moved(airport, { north: 560 }) }, "place", "too far away"],
  ["typed text without choosing a place", { place: { name: "Airport" } }, "place", "Choose a place from the list"],
  ["no place", { place: null }, "place", "Choose a place from the list"],
  ["a place inside the campus area", { place: { name: "Gate", ...moved(campus, { north: 1.9 }) } }, "place", "right by campus"],
  ["the campus pin outside the campus area", { campusPoint: moved(campus, { east: 2.1 }) }, "campusPoint", "within 2 km of campus"],
  ["no direction", { direction: "sideways" }, "direction", "Choose a direction."],
  ["a place without a name", { place: { ...airport, name: "  " } }, "place", "Give this place a name."],
  ["a name above its limit", { place: { ...airport, name: "a".repeat(101) } }, "place", "up to 100 characters"],
  ["a name that turns the text around", { place: { ...airport, name: "Gate\u202e2" } }, "place", "can’t be shown"],
])("TEST-14 and TEST-89: %s is refused next to its field, in a search and in a new group", (_, wrong, field, message) => {
  for (const seen of [problems(tripInput(now), { ...trip, ...wrong }), problems(groupInput(now), { ...group, ...wrong })]) {
    expect(seen).toEqual({ [field]: expect.stringContaining(message) });
  }
});

test("TEST-14 and TEST-90: a group has to leave late enough that it does not close at once", () => {
  const leavingIn30Minutes = { departure: { date: "2027-01-15", time: "18:30" } };
  expect(problems(groupInput(now), { ...group, ...leavingIn30Minutes })).toEqual({
    departure: "That’s too soon for others to join. Choose a time more than an hour from now.",
  });
  // Other groups may still leave then, so a search is fine.
  expect(problems(tripInput(now), { ...trip, ...leavingIn30Minutes })).toEqual({});

  const leavingInAnHour = { ...group, departure: { date: "2027-01-15", time: "19:01" } };
  expect(problems(groupInput(now), leavingInAnHour)).toEqual({});
  expect(Object.keys(problems(groupInput(fromIndianTime("2027-01-15", "18:01")), leavingInAnHour))).toEqual(["departure"]);
});

test.each([
  ["1 seat", { seats: 1 }, "seats"],
  ["7 seats", { seats: 7 }, "seats"],
  ["2.5 seats", { seats: 2.5 }, "seats"],
  ["text as seats", { seats: "4" }, "seats"],
  ["no seats", { seats: undefined }, "seats"],
  ["a fare of 0", { fare: 0 }, "fare"],
  ["a fare below 0", { fare: -100 }, "fare"],
  ["a fare above its limit", { fare: 50_001 }, "fare"],
  ["half a rupee", { fare: 99.5 }, "fare"],
  ["text as fare", { fare: "1200" }, "fare"],
])("TEST-82: %s is refused with a message", (_, wrong, field) => {
  expect(Object.keys(problems(groupInput(now), { ...group, ...wrong }))).toEqual([field]);
});

test("every problem of a form is reported at once", () => {
  expect(Object.keys(problems(groupInput(now), {})).sort()).toEqual(["campusPoint", "departure", "direction", "place", "seats"]);
  expect(problems(groupInput(now), null)).toEqual({ form: "Tell us about your trip." });
});

test.each(["UTC", "America/New_York", "Pacific/Auckland"])("TEST-16: with a server in %s, 11:45 pm is still 11:45 pm in India", (zone) => {
  vi.stubEnv("TZ", zone);
  // Proves that this test really runs in another time zone.
  expect(new Date("2027-01-15T12:00:00Z").getHours()).not.toBe(17);

  const { departsAt } = groupInput(now).parse(group);
  expect(departsAt.toISOString()).toBe("2027-01-15T18:15:00.000Z");
  expect([formatTime(departsAt), formatDate(departsAt)].map(withSpaces)).toEqual(["11:45 pm", "Fri 15 Jan"]);
  expect(toIndianTime(departsAt)).toEqual(trip.departure);
});

test("a time that has passed is refused, unless earlier ones are allowed as well", () => {
  const past = { ...trip, departure: { date: "2027-01-15", time: "17:00" } };
  expect(problems(tripInput(now), past)).toEqual({ departure: "That time has already passed. Choose a later one." });
  const [hourAgo, twoHoursAgo] = [1, 2].map((hours) => new Date(now.getTime() - hours * 60 * 60_000)) as [Date, Date];
  expect(tripInput(now, twoHoursAgo).safeParse(past).success).toBe(true);
  expect(tripInput(now, hourAgo).safeParse(past).success).toBe(false);
});

test("a name can have an emoji, the way a phone writes it", () => {
  for (const name of ["Café ☕️", "Café 😀", "Gate 2 ❤️"]) {
    expect(tripInput(now).safeParse({ ...trip, place: { ...trip.place, name } }).success, name).toBe(true);
  }
});

test("days are counted on an Indian calendar", () => {
  const [late, early] = [fromIndianTime("2027-01-15", "23:45"), fromIndianTime("2027-01-16", "00:30")];
  expect(calendarDaysBetween(late, early)).toBe(1);
  expect(calendarDaysBetween(early, late)).toBe(-1);
  const days = [late, early, fromIndianTime("2027-01-17", "00:30")].map((at) => formatDay(at, now));
  expect(days.map(withSpaces)).toEqual(["Today, Fri 15 Jan", "Tomorrow, Sat 16 Jan", "Sun 17 Jan"]);
  expect(withSpaces(formatLongDay(early, now))).toBe("Tomorrow, Saturday 16 January");
  // A line can only end after "Today" or "Tomorrow", and not within the date.
  expect(formatDay(late, now).split(" ")).toHaveLength(2);
});

test("for the first hours of a day, it is clear which night is meant", () => {
  const at = (time: string) => nightOf(fromIndianTime("2027-01-18", time));
  // 12:30 am on this Monday is late on Sunday night.
  expect([at("00:00"), at("00:30"), at("03:59")]).toEqual(["Sunday", "Sunday", "Sunday"]);
  expect([at("04:00"), at("12:30"), at("23:59")]).toEqual([undefined, undefined, undefined]);
});

test("a form offers the days of an Indian calendar, also early in the morning, when it is still yesterday elsewhere", () => {
  const offered = (time: string) => daysToChoose(fromIndianTime("2027-01-15", time));
  for (const time of ["00:30", "05:15", "23:59"]) expect(offered(time), time).toEqual({ first: "2027-01-15", last: "2027-07-15" });
});

test("the last day that can be chosen is six months ahead, also after a long month", () => {
  const last = (date: string) => toIndianTime(furthestDeparture(fromIndianTime(date, "09:00")));
  expect(last("2027-01-15")).toEqual({ date: "2027-07-15", time: "23:59" });
  expect(last("2026-08-31")).toEqual({ date: "2027-02-28", time: "23:59" });
  expect(last("2026-12-26").date).toBe("2027-06-26");
});

test("times are written the way people say them", () => {
  expect([1, 20, 60, 61, 130].map((minutes) => formatDuration(minutes * 60_000))).toEqual([
    "1 minute",
    "20 minutes",
    "1 hour",
    "1 hour 1 minute",
    "2 hours 10 minutes",
  ]);
});
