import { expect, test, vi } from "vitest";
import { POST as bookingRoute } from "@/app/api/groups/[id]/booking/route";
import { POST as leaveRoute } from "@/app/api/groups/[id]/leave/route";
import type { BookingStatus } from "@/rules/groups";
import { hour } from "@/rules/time";
import { db } from "@/server/db";
import { searchGroups } from "@/server/groups";
import { lockStudent } from "@/server/memberships";
import { findNotifications } from "@/server/notifications";
import { person } from "../steps/people";
import {
  approve,
  ask,
  book,
  create,
  createForApproval,
  expectNoMixUp,
  groupOf,
  join,
  leave,
  membersOf,
  news,
  race,
  requestsOf,
  saved,
  startEachTestInTheMorning,
  view,
  withdraw,
} from "./actions";
import { request, signedIn } from "./requests";
import { sampleTrip } from "./sample-trips";

/* How far the organiser is with the booking (REQ-13). */
startEachTestInTheMorning();

const { departsAt } = sampleTrip();
const aDayLater = (days: number) => ({ minutesLater: days * 24 * 60 });
const closed = { status: 409, message: "Too late to join. Booking has just started." };

test("TEST-69: a full group stays not booked until its organiser says something else", async () => {
  const groupId = await groupOf(["Priya", "Rohan"], { seats: 2 });
  expect(await view("Rohan", groupId)).toMatchObject({ isFull: true, booking: "not_booked", isBooking: false });
});

test("TEST-70: starting to book closes the group, tells everyone concerned, and shows the numbers. Going back opens it again", async () => {
  const groupId = await createForApproval("Priya");
  await approve("Priya", await ask("Rohan", groupId));
  await ask("Meera", groupId);
  expect((await view("Rohan", groupId)).people![0]!.phone).toBeNull();
  await news();

  await book("Priya", groupId, "booking");
  expect(await news()).toEqual(["Meera: closed Priya", "Rohan: booking Priya"]);
  expect(await requestsOf("Meera")).toEqual(["closed"]);
  expect((await view("Rohan", groupId)).people![0]!.phone).toBe(person("Priya").phone);
  expect((await view("Ananya", groupId)).people).toBeNull();
  await expect(ask("Ananya", groupId)).rejects.toMatchObject(closed);
  // TEST-22: nobody finds it now.
  const found = async () => (await searchGroups(person("Ananya").id, sampleTrip(), new Date())).close.map(({ id }) => id);
  expect(await found()).toEqual([]);

  await book("Priya", groupId, "booked");
  await book("Priya", groupId, "booked");
  expect(await news()).toEqual(["Rohan: booked Priya"]);
  await book("Priya", groupId, "not_booked");
  expect(await news()).toEqual(["Rohan: booking_stopped Priya"]);
  expect((await view("Rohan", groupId)).people![0]!.phone).toBeNull();
  expect(await found()).toEqual([groupId]);
  // Whose request was closed can ask again.
  await approve("Priya", await ask("Meera", groupId));
  expect(await membersOf(groupId)).toHaveLength(3);
});

test("TEST-70: going straight to booked closes the requests as well", async () => {
  const groupId = await createForApproval("Priya");
  await ask("Meera", groupId);
  await news();
  await book("Priya", groupId, "booked");
  expect([await requestsOf("Meera"), await news()]).toEqual([["closed"], ["Meera: closed Priya"]]);
});

test("TEST-70: after the closing time, going back does not open the group, and nobody is told about requests that ran out", async () => {
  const groupId = await createForApproval("Priya");
  await ask("Meera", groupId);
  vi.setSystemTime(departsAt.getTime() - hour);
  await news();
  await book("Priya", groupId, "booked");
  expect(await news()).toEqual([]);
  expect((await view("Meera", groupId)).yourRequest!.state).toBe("expired");
  await book("Priya", groupId, "not_booked");
  await expect(ask("Ananya", groupId)).rejects.toMatchObject({ message: "Too late to join. This ride leaves in less than an hour." });
});

test("TEST-11 and TEST-68: only the organiser says how far the booking is, and only until departure", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  for (const name of ["Rohan", "Ananya", "Latha"]) await expect(book(name, groupId, "booked")).rejects.toMatchObject({ status: 403 });
  vi.setSystemTime(departsAt);
  await expect(book("Priya", groupId, "booked")).rejects.toMatchObject({ message: "This ride has already left." });
  expect((await saved(groupId)).booking).toBe("not_booked");
});

test("TEST-54: nobody leaves a ride that is being booked without having read it", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  const question = (booking: BookingStatus) => ({
    status: 409,
    message: "This ride has just changed. Do you still want to leave?",
    more: { agree: { seen: { booking, outcome: "seat" } } },
  });
  await book("Priya", groupId, "booking");
  await expect(leave("Rohan", groupId)).rejects.toMatchObject(question("booking"));
  await book("Priya", groupId, "booked");
  await expect(leave("Rohan", groupId)).rejects.toMatchObject(question("booked"));
  await leave("Rohan", groupId, { booking: "booked", outcome: "seat" });
  expect(await membersOf(groupId)).toHaveLength(2);
  // The seat is free, but the group stays closed.
  await expect(join("Rohan", groupId)).rejects.toMatchObject(closed);
});

test("TEST-54: whoever has read that booking has started can leave, also when it is booked or called off by then", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  const seen = { booking: "booking", outcome: "seat" } as const;
  await book("Priya", groupId, "booked");
  await leave("Rohan", groupId, seen);
  await book("Priya", groupId, "not_booked");
  await leave("Meera", groupId, seen);
  expect(await membersOf(groupId)).toEqual([person("Priya").id]);
});

test("TEST-56: when the organiser of a booked ride leaves, the next one has to confirm the booking, and the group stays closed", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  await book("Priya", groupId, "booked");
  await news();
  await leave("Priya", groupId, { booking: "booked", outcome: "handover" });
  expect(await saved(groupId)).toMatchObject({ organiserId: person("Rohan").id, booking: "booking" });
  const readBy = async (name: string) => (await findNotifications(person(name).id, new Date()))[0]!.text;
  expect(await readBy("Rohan")).toMatch(/It was already booked\. Check that the booking is still valid, then update the booking status\.$/);
  expect(await readBy("Meera")).toMatch(/It was already booked, and the booking has to be confirmed again\.$/);
  expect(await news()).toEqual(["Meera: organiser_left Rohan", "Rohan: took_over Priya"]);
  await expect(join("Ananya", groupId)).rejects.toMatchObject(closed);
  await book("Rohan", groupId, "booked");
  // Without a booking, there is nothing to confirm.
  await book("Rohan", groupId, "not_booked");
  await leave("Rohan", groupId);
  expect((await saved(groupId)).booking).toBe("not_booked");
  expect(await readBy("Meera")).not.toContain("booked");
});

test("starting to book while someone joins, asks, is accepted, or takes a request back", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 40; round++) {
    const what = (["join", "ask", "approve", "withdraw"] as const)[Math.floor(round / 2) % 4]!;
    const groupId = await create("Priya", { joining: what === "join" ? "open" : "approval", ...aDayLater(round) });
    const meeras = what === "approve" || what === "withdraw" ? await ask("Meera", groupId) : "";
    await news();
    const act = { join: () => join("Meera", groupId), ask: () => ask("Meera", groupId), approve: () => approve("Priya", meeras), withdraw: () => withdraw("Meera", groupId) }[what];
    const { refused } = await race(round, act, () => book("Priya", groupId, "booking"));
    outcomes.add(`${what} ${refused.length === 0 ? "first" : "too late"}`);
    // Whoever still waited is told once, and nobody else.
    const { yourRequest, isMember } = await view("Meera", groupId);
    expect((await news()).filter((line) => line.startsWith("Meera: closed"))).toHaveLength(yourRequest?.state === "closed" ? 1 : 0);
    expect(yourRequest?.state).not.toBe("waiting");
    expect(isMember).toBe((what === "join" || what === "approve") && refused.length === 0);
  }
  expect(outcomes.size, [...outcomes].join()).toBe(7 + Number(outcomes.has("withdraw too late")));
  expect(outcomes).toContain("join too late");
});

test("starting to book while a member leaves: either they were gone before, or they are asked first", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan", "Meera"], aDayLater(round));
    const { refused } = await race(round, () => leave("Rohan", groupId), () => book("Priya", groupId, "booking"));
    outcomes.add(refused.length === 0 ? "gone" : "asked");
    expect(await membersOf(groupId)).toHaveLength(refused.length === 0 ? 2 : 3);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["asked", "gone"]);
});

test("DEC-18: booking does not wait for a member who is busy with something else", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  await db.transaction(async (tx) => {
    await lockStudent(tx, person("Rohan").id);
    await book("Priya", groupId, "booking");
  });
  expect((await saved(groupId)).booking).toBe("booking");
});

test("an organiser who accepts on a page that is a moment behind reads that the request is closed", async () => {
  const groupId = await createForApproval("Priya");
  const rohans = await ask("Rohan", groupId);
  await book("Priya", groupId, "booking");
  await expect(approve("Priya", rohans)).rejects.toMatchObject({ status: 409, message: "This request is closed. New people can’t join this ride any more." });
});

test("through the API: only the three known steps, and leaving needs to say what the page showed", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  const [priya, rohan] = [await signedIn("Priya"), await signedIn("Rohan")];
  const send = (route: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>, body: unknown, headers: object) =>
    route(request(`/api/groups/${groupId}/x`, { method: "POST", body: JSON.stringify(body), headers: { ...headers } }), { params: Promise.resolve({ id: groupId }) });
  for (const body of [{}, { booking: "maybe" }, null]) expect((await send(bookingRoute, body, priya)).status).toBe(400);
  expect((await send(bookingRoute, { booking: "booked" }, rohan)).status).toBe(403);
  expect((await send(bookingRoute, { booking: "booked" }, priya)).status).toBe(200);
  expect((await send(leaveRoute, {}, rohan)).status).toBe(400);
  for (const seen of ["booked", { booking: "booked" }, { booking: "booked", outcome: "maybe" }]) expect((await send(leaveRoute, { seen }, rohan)).status).toBe(400);
  const question = await send(leaveRoute, { seen: { booking: "not_booked", outcome: "seat" } }, rohan);
  const { agree } = await question.json();
  expect([question.status, agree]).toEqual([409, { seen: { booking: "booked", outcome: "seat" } }]);
  expect((await send(leaveRoute, agree, rohan)).status).toBe(200);
});
