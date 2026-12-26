import { expect, test } from "vitest";
import { chatLink, shareLink } from "@/rules/whatsapp";
import { person } from "../steps/people";
import { airport, sampleTrip, withSpaces } from "./sample-trips";

const textOf = (link: string) => withSpaces(new URL(link).searchParams.get("text")!);

test("TEST-72: sharing a group opens WhatsApp with the trip, the seats left, and the link", () => {
  const address = "https://campusride.example/groups/0123456789abcdef";
  const link = shareLink({ ...sampleTrip({ minutesLater: 45 }), seatsLeft: 2 }, address);
  expect(link).toMatch(/^https:\/\/wa\.me\/\?text=/);
  // WhatsApp shows a "+" as a plus sign, not as a space.
  expect(link).not.toContain("+");
  expect(textOf(link)).toBe(
    `Sharing a ride from IIIT Bangalore to Kempegowda International Airport\nSat 16 Jan, 12:30 am (late on Friday night) · 2 seats left\nJoin here: ${address}`,
  );
});

test("the other direction, one seat, and a name with special characters", () => {
  const place = { ...airport, name: "T1 & T2 #3 100%" };
  const text = textOf(shareLink({ ...sampleTrip({ direction: "to_campus", place }), seatsLeft: 1 }, "https://campusride.example"));
  expect(text).toContain("Sharing a ride from T1 & T2 #3 100% to IIIT Bangalore\nFri 15 Jan, 11:45 pm · 1 seat left");
});

test("TEST-71: the chat opens with the Indian number of that person", () => {
  expect(chatLink(person("Priya").phone)).toBe("https://wa.me/910000000001");
});
