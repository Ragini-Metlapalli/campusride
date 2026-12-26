import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { POST as cancelRoute } from "@/app/api/groups/[id]/cancel/route";
import { POST as changeRoute } from "@/app/api/groups/[id]/change/route";
import { POST as removeRoute } from "@/app/api/groups/[id]/remove/route";
import { signedOut } from "@/messages";
import { hour, minute, toIndianTime } from "@/rules/time";
import { db } from "@/server/db";
import { formerMembers } from "@/server/db/schema";
import { findAskedGroups, findTrips, searchGroups } from "@/server/groups";
import { lockStudent } from "@/server/memberships";
import { findNotifications } from "@/server/notifications";
import { person } from "../steps/people";
import {
  approve,
  ask,
  book,
  cancel,
  change,
  create,
  createForApproval,
  expectNoMixUp,
  groupOf,
  join,
  leave,
  membersOf,
  news,
  race,
  remove,
  requestsOf,
  saved,
  startEachTestInTheMorning,
  view,
  withdraw,
} from "./actions";
import { request, signedIn } from "./requests";
import { airport, campus, moved, sampleTrip } from "./sample-trips";

/* What only an organiser can do: cancel, remove, and change (REQ-11). */
startEachTestInTheMorning();

const { departsAt } = sampleTrip();
const id = (name: string) => person(name).id;
const aDayLater = (days: number) => ({ minutesLater: days * 24 * 60 });
const later = (minutes: number) => new Date(departsAt.getTime() + minutes * minute);
const cancelled = { status: 409, message: "This ride was cancelled." };

const found = async (name: string) => (await searchGroups(id(name), sampleTrip(), new Date())).close.map((group) => group.id);

test("TEST-64: cancelling takes the group out of the results, tells everyone, and frees them for another one", async () => {
  const [groupId, other] = [await createForApproval("Priya"), await create("Vikram", { minutesLater: 30 })];
  await approve("Priya", await ask("Rohan", groupId));
  await approve("Priya", await ask("Meera", groupId));
  await ask("Ananya", groupId);
  expect(await found("Sneha")).toContain(groupId);
  await news();

  await cancel("Priya", groupId, ["Rohan", "Meera"]);
  expect(await saved(groupId)).toMatchObject({ status: "cancelled" });
  expect(await membersOf(groupId)).toEqual([]);
  expect(await news()).toEqual(["Ananya: cancelled Priya", "Meera: cancelled Priya", "Rohan: cancelled Priya"]);
  expect(await requestsOf("Ananya")).toEqual(["closed"]);
  expect(await found("Sneha")).toEqual([other]);
  await join("Rohan", other);
  // Pressing it twice is fine, and tells nobody again.
  await news();
  await cancel("Priya", groupId, []);
  expect(await news()).toEqual([]);
  for (const action of [() => join("Sneha", groupId), () => ask("Sneha", groupId), () => remove("Priya", groupId, "Meera"), () => change("Priya", groupId, { seats: 5 })]) {
    await expect(action()).rejects.toMatchObject(cancelled);
  }
});

test("an organiser who has not read the names of everyone who would lose their ride is asked again, with all of them", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  await join("Meera", groupId);
  const question = (who: string) => ({ status: 409, message: `Someone else has just joined. ${who}. Do you still want to cancel?` });
  await expect(cancel("Priya", groupId, ["Rohan"])).rejects.toMatchObject({
    ...question("Rohan Mehta and Meera Iyer will lose their seats"),
    more: { agree: { others: [id("Rohan"), id("Meera")] } },
  });
  // Just as many people as on the page, but another one.
  await leave("Rohan", groupId);
  await expect(cancel("Priya", groupId, ["Rohan"])).rejects.toMatchObject(question("Meera Iyer will lose their seat"));
  expect((await saved(groupId)).status).toBe("active");
  // Fewer than they have read about is no reason to ask.
  await cancel("Priya", groupId, ["Rohan", "Meera"]);
  expect((await saved(groupId)).status).toBe("cancelled");
});

test("TEST-65: a member leaves while the organiser cancels", async () => {
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan", "Meera"], aDayLater(round));
    const { refused } = await race(round, () => leave("Rohan", groupId), () => cancel("Priya", groupId, ["Rohan", "Meera"]));
    expect(refused).toEqual([]);
    expect((await saved(groupId)).status).toBe("cancelled");
    expect(await db.$count(formerMembers, eq(formerMembers.groupId, groupId))).toBe(3);
    await expectNoMixUp();
  }
});

test("cancelling while someone joins or is accepted: either they are told, or they are refused", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 24; round++) {
    const joining = round % 4 < 2 ? "open" : "approval";
    const groupId = await create("Priya", { joining, ...aDayLater(round) });
    const meeras = joining === "approval" ? await ask("Meera", groupId) : undefined;
    await news();
    const enter = meeras ? () => approve("Priya", meeras) : () => join("Meera", groupId);
    const { refused } = await race(round, enter, () => cancel("Priya", groupId));
    outcomes.add(`${joining} ${refused.length === 0 ? "in and told" : "refused"}`);
    expect(await membersOf(groupId)).toEqual([]);
    const told = (await news()).filter((line) => line.startsWith("Meera: cancelled"));
    expect(told).toHaveLength(meeras || refused.length === 0 ? 1 : 0);
  }
  expect([...outcomes].sort()).toEqual(["approval in and told", "approval refused", "open in and told", "open refused"]);
});

test("DEC-18: cancelling does not wait for a member who is busy with something else", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  await db.transaction(async (tx) => {
    await lockStudent(tx, id("Rohan"));
    await cancel("Priya", groupId);
  });
  expect(await membersOf(groupId)).toEqual([]);
});

test("TEST-63: a removed member is told, their seat is free, and they cannot come back in any way", async () => {
  for (const [round, joining] of (["open", "approval"] as const).entries()) {
    const groupId = await create("Priya", { joining, ...aDayLater(round * 2) });
    for (const name of ["Rohan", "Meera"]) await (joining === "open" ? join(name, groupId) : approve("Priya", await ask(name, groupId)));
    await news();
    await remove("Priya", groupId, "Rohan");
    // Priya did it herself, so nobody has to tell her.
    expect(await news()).toEqual(["Meera: left Rohan", "Rohan: removed Priya"]);
    expect(await membersOf(groupId)).toEqual([id("Priya"), id("Meera")]);
    const refusal = { status: 409, message: "You were removed from this ride, so you can’t join it again." };
    for (const comeBack of [join, ask]) await expect(comeBack("Rohan", groupId)).rejects.toMatchObject(refusal);
    await remove("Priya", groupId, "Rohan");
    expect(await news()).toEqual([]);
    expect(await view("Rohan", groupId)).toMatchObject({ isMember: false, people: null, yourExit: "removed" });
  }
  // TEST-22: they do not find it any more, but everyone else does.
  expect([await found("Rohan"), (await found("Sneha")).length]).toEqual([[], 1]);
});

test("TEST-63: a removal counts for good, also for someone who had left and come back before", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  await leave("Rohan", groupId);
  await join("Rohan", groupId);
  await remove("Priya", groupId, "Rohan");
  await expect(join("Rohan", groupId)).rejects.toMatchObject({ message: "You were removed from this ride, so you can’t join it again." });
});

test("TEST-91: an organiser cannot remove themselves, nor somebody who is not in the ride", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  await expect(remove("Priya", groupId, "Priya")).rejects.toMatchObject({ status: 409, message: "You can’t remove yourself. Leave the ride instead." });
  await expect(remove("Priya", groupId, "Meera")).rejects.toMatchObject({ status: 409, message: "This person isn’t in your ride." });
  // Someone who went by themselves could come back, so the organiser must not believe that they are out for good.
  await leave("Rohan", groupId);
  await expect(remove("Priya", groupId, "Rohan")).rejects.toMatchObject({ status: 409, message: "Rohan Mehta has already left your ride." });
  await join("Rohan", groupId);
  await remove("Priya", groupId, "Rohan");
  expect(await membersOf(groupId)).toEqual([id("Priya")]);
});

test("removing someone at the moment they leave: they are out, and only told if they were removed", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan", "Meera"], aDayLater(round));
    await news();
    await race(round, () => remove("Priya", groupId, "Rohan"), () => leave("Rohan", groupId));
    expect(await membersOf(groupId)).toEqual([id("Priya"), id("Meera")]);
    const { yourExit } = await view("Rohan", groupId);
    outcomes.add(yourExit!);
    expect((await news()).includes("Rohan: removed Priya")).toBe(yourExit === "removed");
  }
  expect([...outcomes].sort()).toEqual(["left", "removed"]);
});

test("an organiser who removes the next in line while they hand over: the group always has an organiser who is in it", async () => {
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan", "Meera"], aDayLater(round));
    await race(round, () => remove("Priya", groupId, "Rohan"), () => leave("Priya", groupId));
    await expectNoMixUp();
  }
});

test("TEST-57: the trip can change as long as nobody else is in it or waiting", async () => {
  const groupId = await createForApproval("Priya");
  await change("Priya", groupId, { departure: later(90), place: moved(airport, { north: 1 }), campusPoint: moved(campus, { east: 1 }) });
  expect(await saved(groupId)).toMatchObject({ departsAt: later(90), placeLatitude: moved(airport, { north: 1 }).latitude, campusLongitude: moved(campus, { east: 1 }).longitude });
  await expectNoMixUp();

  await ask("Rohan", groupId);
  const locked = (reason: string) => ({ status: 409, message: `${reason}, so the time and places can’t be changed.`, more: { isLocked: true } });
  await expect(change("Priya", groupId, { departure: later(0) })).rejects.toMatchObject(locked("Someone has asked to join"));
  await withdraw("Rohan", groupId);
  await change("Priya", groupId, { departure: later(0) });
  await approve("Priya", await ask("Rohan", groupId));
  for (const changes of [{ departure: later(5) }, { place: airport }, { campusPoint: moved(campus, { north: 1 }) }, { departure: later(5), seats: 5 }]) {
    await expect(change("Priya", groupId, changes)).rejects.toMatchObject(locked("Others have joined"));
  }
  expect(await saved(groupId)).toMatchObject({ departsAt, seats: 4 });
  // Sending the same trip along is not a change.
  const { placeName: name, placeLatitude: latitude, placeLongitude: longitude } = await saved(groupId);
  await change("Priya", groupId, { departure: departsAt, place: { name, latitude, longitude }, seats: 5 });
  expect(await saved(groupId)).toMatchObject({ departsAt, seats: 5 });
  // Alone again, everything is open again.
  await leave("Rohan", groupId);
  await change("Priya", groupId, { departure: later(10) });
});

test("TEST-57: every part of a changed trip is saved, also another name for the same spot", async () => {
  const groupId = await create("Priya");
  const trip = { place: { ...moved(airport, { north: 1, east: 1 }), name: "Terminal 2" }, campusPoint: moved(campus, { north: 1, east: 1 }) };
  await change("Priya", groupId, trip);
  expect(await view("Priya", groupId)).toMatchObject(trip);
  await change("Priya", groupId, { place: { ...trip.place, name: "Terminal 1" } });
  expect((await saved(groupId)).placeName).toBe("Terminal 1");
});

test("TEST-58: a change is refused if it clashes with another ride or request of the organiser, and names it", async () => {
  const [groupId, ride, asked] = [
    await create("Priya"),
    await create("Rohan", aDayLater(2)),
    await createForApproval("Meera", aDayLater(5)),
  ];
  await join("Priya", ride);
  await ask("Priya", asked);
  await expect(change("Priya", groupId, { departure: later(2 * 24 * 60 - 300) })).rejects.toMatchObject({
    status: 409,
    message: expect.stringMatching(/^You already have a ride around that time: the ride to Kempegowda International Airport, .+11:45\spm\.$/),
    more: { yourGroups: [ride] },
  });
  await expect(change("Priya", groupId, { departure: later(5 * 24 * 60 + 300) })).rejects.toMatchObject({
    message: expect.stringMatching(/^You’ve asked to join another ride around that time: .+Cancel that request first\.$/),
    more: { yourGroups: [asked] },
  });
  expect((await saved(groupId)).departsAt).toEqual(departsAt);
  await change("Priya", groupId, { departure: later(3 * 24 * 60) });
  await expectNoMixUp();
});

test("TEST-59: after the closing time, the trip stays as it is, but the seats and the fare can still change", async () => {
  const groupId = await createForApproval("Priya");
  const rohans = await ask("Rohan", groupId);
  vi.setSystemTime(departsAt.getTime() - hour);
  await expect(change("Priya", groupId, { departure: later(300) })).rejects.toMatchObject({
    status: 409,
    message: "You leave in less than an hour, so the time and places can’t be changed.",
    more: { isLocked: true },
  });
  await expect(approve("Priya", rohans)).rejects.toMatchObject({ message: "This request has expired." });
  await change("Priya", groupId, { seats: 6, fare: 900 });
  expect(await saved(groupId)).toMatchObject({ departsAt, seats: 6, fare: 900 });
});

test("TEST-60: a group that has departed does not stand in the way of a change", async () => {
  const [first, second] = [await create("Priya"), await create("Priya", aDayLater(1))];
  await expect(change("Priya", second, { departure: later(8 * 60) })).rejects.toMatchObject({ more: { yourGroups: [first] } });
  vi.setSystemTime(departsAt);
  await change("Priya", second, { departure: later(8 * 60) });
  expect((await saved(second)).departsAt).toEqual(later(8 * 60));
});

test("TEST-62: the seats never go below the number of members, and the others are told once about a change", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"], { fare: 1200 });
  await news();
  await expect(change("Priya", groupId, { seats: 2 })).rejects.toMatchObject({ status: 409, more: { problems: { seats: "3 people are already in, so choose at least 3 seats." } } });
  expect(await news()).toEqual([]);
  await change("Priya", groupId, { seats: 3, fare: 1500 });
  expect(await news()).toEqual(["Meera: changed Priya", "Rohan: changed Priya"]);
  // Full now, so everyone sees the numbers.
  expect(await view("Rohan", groupId)).toMatchObject({ isFull: true, showsNumbers: true, fare: 1500 });
  await change("Priya", groupId, { seats: 3, fare: 1500 });
  await change("Priya", groupId, {});
  expect(await news()).toEqual([]);
  await change("Priya", groupId, { fare: null });
  expect((await saved(groupId)).fare).toBeNull();
  expect((await findNotifications(id("Rohan"), new Date()))[0]!.text).toMatch(/It now has 3 seats\.$/);
});

test("lowering the seats while someone joins: never more people than seats", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan"], { seats: 3, ...aDayLater(round) });
    const { done } = await race(round, () => change("Priya", groupId, { seats: 2 }), () => join("Meera", groupId));
    expect(done).toHaveLength(1);
    outcomes.add(String((await saved(groupId)).seats));
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["2", "3"]);
});

test("moving a group while its organiser gets a seat elsewhere: never two rides for one trip", async () => {
  for (let round = 0; round < 20; round++) {
    const days = round * 6;
    const [own, other] = [await create("Priya", aDayLater(days)), await createForApproval("Meera", aDayLater(days + 3))];
    const priyas = await ask("Priya", other);
    await race(round, () => change("Priya", own, { departure: later((days + 3) * 24 * 60 + 60) }), () => approve("Meera", priyas));
    await expectNoMixUp();
  }
});

test("TEST-11 and TEST-68: nobody but the organiser can do any of this, and nobody at all after departure", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  const everything = (name: string) => [() => cancel(name, groupId), () => remove(name, groupId, "Meera"), () => change(name, groupId, { seats: 6 }), () => change(name, groupId, { departure: later(60) }), () => book(name, groupId, "booked")];
  const before = [await saved(groupId), await membersOf(groupId)];
  for (const name of ["Rohan", "Ananya", "Latha"]) {
    for (const action of everything(name)) await expect(action(), name).rejects.toMatchObject({ status: 403, message: "You don’t manage this ride." });
  }
  expect([await saved(groupId), await membersOf(groupId)]).toEqual(before);
  vi.setSystemTime(departsAt);
  for (const action of everything("Priya")) await expect(action()).rejects.toMatchObject({ status: 409, message: "This ride has already left." });
  expect([await saved(groupId), await membersOf(groupId)]).toEqual(before);
  // An organiser who has handed over is not one any more.
  vi.setSystemTime(departsAt.getTime() - 2 * hour);
  await leave("Priya", groupId);
  for (const action of everything("Priya")) await expect(action()).rejects.toMatchObject({ status: 403 });
});

test("REQ-18: a cancelled trip and one that someone was removed from stay in My trips until the ride would have left", async () => {
  const [first, second, third] = [await groupOf(["Priya", "Rohan"]), await groupOf(["Priya", "Rohan"], aDayLater(1)), await groupOf(["Priya", "Rohan"], aDayLater(2))];
  await cancel("Priya", first);
  await remove("Priya", second, "Rohan");
  await leave("Rohan", third);
  const ended = async (now = new Date()) => (await findTrips(id("Rohan"), now)).ended.map(({ id, how }) => [id, how]).sort();
  expect(await ended()).toEqual([[first, "cancelled"], [second, "removed"]].sort());
  expect((await findTrips(id("Rohan"), new Date())).upcoming).toEqual([]);
  expect(await ended(departsAt)).toEqual([[second, "removed"]]);
  // They carry no names apart from the organiser's.
  expect(JSON.stringify(await findTrips(id("Rohan"), new Date()))).not.toContain("Rohan");
  // Leaving as the last one is the same as cancelling.
  const alone = await create("Vikram");
  await leave("Vikram", alone);
  expect((await findTrips(id("Vikram"), new Date())).ended).toMatchObject([{ id: alone, how: "cancelled" }]);
});

test("REQ-18: a request that ran out is not in My trips any more once the ride is cancelled", async () => {
  const groupId = await createForApproval("Priya");
  await ask("Rohan", groupId);
  vi.setSystemTime(departsAt.getTime() - hour);
  const asked = async () => (await findAskedGroups(id("Rohan"), new Date())).map(({ state }) => state);
  expect(await asked()).toEqual(["expired"]);
  await cancel("Priya", groupId);
  expect(await asked()).toEqual([]);
});

test("through the API: only checked input gets through, and only for whoever is signed in", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
  const send = (route: Route, path: string, body: unknown, headers = {}) =>
    route(request(`/api/groups/${groupId}/${path}`, { method: "POST", body: JSON.stringify(body), headers }), { params: Promise.resolve({ id: groupId }) });
  for (const [route, path] of [[cancelRoute, "cancel"], [changeRoute, "change"], [removeRoute, "remove"]] as const) {
    const refused = await send(route, path, {});
    expect([refused.status, await refused.json()]).toEqual([401, { message: signedOut }]);
  }
  const priya = await signedIn("Priya");
  // TEST-61 and TEST-62.
  const inTenMinutes = { departure: toIndianTime(new Date(Date.now() + 10 * minute)) };
  for (const [body, field] of [
    [inTenMinutes, "departure"],
    [{ departure: toIndianTime(new Date(Date.now() - hour)) }, "departure"],
    [{ place: { ...campus, name: "Library" } }, "place"],
    [{ campusPoint: airport }, "campusPoint"],
    [{ seats: 7 }, "seats"],
    [{ seats: 1 }, "seats"],
    [{ seats: 2.5 }, "seats"],
    [{ fare: 0 }, "fare"],
    [{ fare: "a lot" }, "fare"],
  ] as const) {
    const response = await send(changeRoute, "change", body, priya);
    expect([response.status, Object.keys((await response.json()).problems)], JSON.stringify(body)).toEqual([400, [field]]);
  }
  for (const [route, path, body] of [[cancelRoute, "cancel", {}], [cancelRoute, "cancel", { others: 1 }], [cancelRoute, "cancel", { others: [1] }], [removeRoute, "remove", {}], [removeRoute, "remove", { member: 5 }], [removeRoute, "remove", { member: "\u0000" }], [changeRoute, "change", null]] as const) {
    expect((await send(route, path, body, priya)).status).toBe(400);
  }
  expect((await send(changeRoute, "change", { seats: 3 }, priya)).status).toBe(200);
  expect((await send(removeRoute, "remove", { member: id("Rohan") }, priya)).status).toBe(200);
  expect((await send(cancelRoute, "cancel", { others: [] }, priya)).status).toBe(200);
  expect(await saved(groupId)).toMatchObject({ status: "cancelled", seats: 3 });
});
