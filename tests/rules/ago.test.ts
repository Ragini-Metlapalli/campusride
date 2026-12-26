import { expect, test } from "vitest";
import { day, formatAgo, hour, minute } from "@/rules/time";
import { withSpaces } from "./sample-trips";

test("how long ago something happened: in minutes within the last hour, and as a day and a time before that", () => {
  const now = new Date("2027-01-15T12:00:00+05:30");
  const ago = (passed: number) => withSpaces(formatAgo(new Date(now.getTime() - passed), now));
  expect([minute - 1, minute, 5 * minute, hour - minute].map(ago)).toEqual(["Just now", "1 minute ago", "5 minutes ago", "59 minutes ago"]);
  expect([hour, day, 3 * day].map(ago)).toEqual(["Today, Fri 15 Jan, 11:00 am", "Yesterday, Thu 14 Jan, 12:00 pm", "Tue 12 Jan, 12:00 pm"]);
  // The clock of the database can be a little ahead of the clock of the server.
  expect(ago(-2_000)).toBe("Just now");
});
