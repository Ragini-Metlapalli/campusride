import { and, eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { POST as leaveRoute } from "@/app/api/groups/[id]/leave/route";
import { signedOut } from "@/messages";
import { hour } from "@/rules/time";
import { db } from "@/server/db";
import { formerMembers, groups, notifications, requests } from "@/server/db/schema";
import { createGroup, searchGroups } from "@/server/groups";
import { lockStudent } from "@/server/memberships";
import { findNotifications } from "@/server/notifications";
import { demoAccounts } from "../../scripts/demo-accounts";
import { person } from "../steps/people";
import {
  approve,
  ask,
  atOnce,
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
  startEachTestInTheMorning,
  view,
  withdraw,
} from "./actions";
import { request, signedIn } from "./requests";
import { sampleTrip } from "./sample-trips";

startEachTestInTheMorning();

const id = (name: string) => person(name).id;
const aDayLater = (days: number) => ({ minutesLater: days * 24 * 60 });
const firstName = (userId: string | null) => demoAccounts.find((account) => account.id === userId)?.name.split(" ")[0] ?? "";

/** Whose group it is, and who is in it, the one who joined first at the front. */
async function standing(groupId: string) {
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId));
  return { status: group!.status, organiser: firstName(group!.organiserId), members: (await membersOf(groupId)).map(firstName) };
}

test("TEST-54: a member leaves a group of four. The seat is free, the others are told, and the student can join another one", async () => {
  const [full, other, asked] = [
    await groupOf(["Priya", "Rohan", "Meera", "Arjun"]),
    await create("Ananya", { minutesLater: 30 }),
    await createForApproval("Vikram", { minutesLater: 60 }),
  ];
  // A request that ended when Rohan got a seat elsewhere does not come back.
  await ask("Sneha", asked);
  await join("Sneha", other);
  await expectNoMixUp();
  await news();

  await leave("Rohan", full);
  expect(await standing(full)).toEqual({ status: "active", organiser: "Priya", members: ["Priya", "Meera", "Arjun"] });
  expect(await news()).toEqual(["Arjun: left Rohan", "Meera: left Rohan", "Priya: left Rohan"]);
  expect(await view("Ananya", full)).toMatchObject({ seatsLeft: 1, isAccepting: true });
  await leave("Sneha", other);
  expect(await requestsOf("Sneha")).toEqual(["withdrawn"]);
  await join("Rohan", other);
  // Someone who left can come back, at the end of the line.
  await leave("Rohan", other);
  await join("Rohan", full);
  expect((await standing(full)).members).toEqual(["Priya", "Meera", "Arjun", "Rohan"]);
});

test("TEST-55: when the organiser leaves, whoever joined first takes over, and everyone learns what concerns them", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  await news();
  await leave("Priya", groupId);
  expect(await standing(groupId)).toEqual({ status: "active", organiser: "Rohan", members: ["Rohan", "Meera"] });
  expect(await news()).toEqual(["Meera: organiser_left Rohan", "Rohan: took_over Priya"]);
  expect((await view("Rohan", groupId)).people).toMatchObject([{ isYou: true, isOrganiser: true }, { isOrganiser: false }]);
  // Back in, Priya is an ordinary member.
  await join("Priya", groupId);
  expect(await standing(groupId)).toEqual({ status: "active", organiser: "Rohan", members: ["Rohan", "Meera", "Priya"] });
});

test("TEST-55: the organiser and the next in line leave at the same moment, and the last one takes over", async () => {
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan", "Meera"], aDayLater(round));
    const { refused } = await race(round, () => leave("Priya", groupId), () => leave("Rohan", groupId));
    expect(refused).toEqual([]);
    expect(await standing(groupId)).toEqual({ status: "active", organiser: "Meera", members: ["Meera"] });
    const toMeera = and(eq(notifications.groupId, groupId), eq(notifications.userId, id("Meera")), eq(notifications.kind, "took_over"));
    expect(await db.$count(notifications, toMeera)).toBe(1);
    await expectNoMixUp();
  }
});

test("TEST-55: when both of two leave at the same moment, the group is cancelled", async () => {
  for (let round = 0; round < 20; round++) {
    const groupId = await groupOf(["Priya", "Rohan"], aDayLater(round));
    const { refused } = await race(round, () => leave("Priya", groupId), () => leave("Rohan", groupId));
    expect(refused).toEqual([]);
    expect(await standing(groupId)).toMatchObject({ status: "cancelled", members: [] });
    await expectNoMixUp();
  }
});

test("an organiser who leaves alone cancels the group, and whoever has asked is told", async () => {
  const groupId = await createForApproval("Priya");
  await ask("Rohan", groupId);
  await news();
  await leave("Priya", groupId);
  expect(await standing(groupId)).toMatchObject({ status: "cancelled", members: [] });
  expect(await requestsOf("Rohan")).toEqual(["closed"]);
  expect(await news()).toEqual(["Rohan: cancelled Priya"]);
  await expect(ask("Meera", groupId)).rejects.toMatchObject({ status: 409, message: "This ride was cancelled." });
  expect((await searchGroups(id("Meera"), sampleTrip(), new Date())).close).toEqual([]);
  // The former organiser does not see who asked any more.
  expect(await view("Priya", groupId)).toMatchObject({ isMember: false, requests: null, people: null, yourExit: "cancelled" });
});

test("in the last hour, requests have run out already, so leaving tells nobody about them", async () => {
  const groupId = await createForApproval("Priya");
  await ask("Rohan", groupId);
  await news();
  vi.setSystemTime(sampleTrip().departsAt.getTime() - hour);
  await leave("Priya", groupId);
  expect(await news()).toEqual([]);
  expect((await view("Rohan", groupId)).yourRequest!.state).toBe("expired");
});

test("an organiser who leaves while someone joins either hands over to them, or the student is told that it was cancelled", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const groupId = await create("Priya", aDayLater(round));
    const { refused } = await race(round, () => leave("Priya", groupId), () => join("Rohan", groupId));
    const { status, members } = await standing(groupId);
    outcomes.add(status);
    expect(members).toEqual(status === "active" ? ["Rohan"] : []);
    expect(refused).toMatchObject(status === "active" ? [] : [{ status: 409, message: "This ride was cancelled." }]);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["active", "cancelled"]);
});

test("the same goes for an organiser who leaves while they accept someone on another device", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const groupId = await createForApproval("Priya", aDayLater(round));
    const rohans = await ask("Rohan", groupId);
    await race(round, () => leave("Priya", groupId), () => approve("Priya", rohans));
    const { status, members } = await standing(groupId);
    outcomes.add(status);
    expect(members).toEqual(status === "active" ? ["Rohan"] : []);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["active", "cancelled"]);
});

test("when a full ride gets a free seat, exactly one of those who want it gets it", async () => {
  for (let round = 0; round < 10; round++) {
    const groupId = await groupOf(["Priya", "Rohan"], { seats: 2, ...aDayLater(round) });
    await leave("Rohan", groupId);
    const { done } = await atOnce(["Ananya", "Meera", "Arjun"].map((name) => () => join(name, groupId)));
    expect(done).toHaveLength(1);
    await expectNoMixUp();
  }
});

test("pressing Leave twice, or without being in the group, changes nothing and is not an error", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  await news();
  const { refused } = await atOnce([() => leave("Rohan", groupId), () => leave("Rohan", groupId)]);
  await leave("Ananya", groupId);
  expect(refused).toEqual([]);
  expect(await news()).toEqual(["Meera: left Rohan", "Priya: left Rohan"]);
  expect(await db.$count(formerMembers)).toBe(1);
  await expect(leave("Rohan", "no-such-group")).rejects.toMatchObject({ status: 404 });
});

test("someone who manages the ride by now, or is the last one in it, is asked again before they leave", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera"]);
  const read = (outcome: "seat" | "handover" | "cancel") => ({ booking: "not_booked" as const, outcome });
  const question = (outcome: "handover" | "cancel") => ({
    status: 409,
    message: "This ride has just changed. Do you still want to leave?",
    more: { agree: { seen: read(outcome) } },
  });
  await leave("Priya", groupId, read("handover"));
  await expect(leave("Rohan", groupId, read("seat"))).rejects.toMatchObject(question("handover"));
  await leave("Meera", groupId, read("seat"));
  await expect(leave("Rohan", groupId, read("handover"))).rejects.toMatchObject(question("cancel"));
  expect(await standing(groupId)).toEqual({ status: "active", organiser: "Rohan", members: ["Rohan"] });
  // The other way round, it means less than what they have read, so they just leave.
  await join("Ananya", groupId);
  await leave("Rohan", groupId, read("cancel"));
  expect(await standing(groupId)).toEqual({ status: "active", organiser: "Ananya", members: ["Ananya"] });
});

test("TEST-68: after departure, nobody can leave any more", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  vi.setSystemTime(sampleTrip().departsAt.getTime() - 1);
  await leave("Rohan", groupId);
  vi.setSystemTime(sampleTrip().departsAt);
  await expect(leave("Priya", groupId)).rejects.toMatchObject({ status: 409, message: "This ride has already left." });
  expect((await standing(groupId)).members).toEqual(["Priya"]);
});

test("REQ-5: a group that someone took over does not count towards their own new groups, and still counts for whoever started it", async () => {
  const start = (name: string, days: number) => createGroup(id(name), { ...sampleTrip(aDayLater(days)), seats: 4 });
  for (let days = 0; days < 10; days++) {
    const groupId = await start("Priya", days);
    await join("Rohan", groupId);
    await leave("Priya", groupId);
  }
  await expect(start("Priya", 20)).rejects.toMatchObject({ status: 429 });
  expect(await start("Rohan", 21)).toBeTruthy();
});

test("TEST-12 and REQ-20: whoever has left sees no other names or numbers any more, not even in old notifications", async () => {
  const groupId = await groupOf(["Priya", "Rohan", "Meera", "Arjun"]);
  const seenBy = async (name: string) => JSON.stringify([await view(name, groupId), await findNotifications(id(name), new Date())]);
  expect(await seenBy("Rohan")).toMatch(/Meera Iyer.*Arjun Menon/);
  await leave("Rohan", groupId);
  const seen = await seenBy("Rohan");
  // The name of the organiser is public.
  expect(seen).toContain("Priya Nair");
  for (const name of ["Meera", "Arjun"]) for (const hidden of [person(name).name, person(name).phone]) expect(seen).not.toContain(hidden);
  expect(seen).toContain("Someone joined your ride");
  // After the handover, Priya is a former member, and Meera is the organiser.
  await leave("Priya", groupId);
  expect(await seenBy("Priya")).not.toMatch(/Arjun|Rohan/);
  expect(await seenBy("Rohan")).not.toMatch(/Arjun|Priya Nair/);
  // Those who are still in read the names.
  expect(await seenBy("Arjun")).toContain("Someone left, and Meera Iyer took over this ride");
});

test("REQ-20: who has asked is only for whoever is the organiser now", async () => {
  const groupId = await createForApproval("Priya");
  for (const name of ["Rohan", "Meera"]) await approve("Priya", await ask(name, groupId));
  await ask("Ananya", groupId);
  await leave("Priya", groupId);
  expect(JSON.stringify(await findNotifications(id("Priya"), new Date()))).not.toMatch(/Ananya|Rohan Mehta asked/);
  // The successor sees who waits, but not their own old request.
  const seen = (await view("Rohan", groupId)).requests!;
  expect(seen.map(({ name, state }) => [name, state])).toEqual([["Meera Iyer", "approved"], ["Ananya Rao", "waiting"]]);
  await leave("Meera", groupId);
  expect((await view("Rohan", groupId)).requests![0]).toMatchObject({ name: "Meera Iyer", state: "gone", email: null });
  await approve("Rohan", String(seen[1]!.id));
  await expect(approve("Priya", String(seen[1]!.id))).rejects.toMatchObject({ status: 404 });
  await expectNoMixUp();
});

test("someone who left by themselves finds the group again, and has no request left to cancel", async () => {
  const groupId = await createForApproval("Priya");
  await approve("Priya", await ask("Rohan", groupId));
  await leave("Rohan", groupId);
  expect((await searchGroups(id("Rohan"), sampleTrip(), new Date())).close.map((group) => group.id)).toEqual([groupId]);
  await expect(withdraw("Rohan", groupId)).rejects.toMatchObject({ message: "This request is already closed, so there’s nothing to cancel." });
});

test("TEST-55: only the successor reads that they took over, and whoever is back in reads nothing about having left", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  expect((await view("Priya", groupId)).hasTakenOver).toBe(false);
  await leave("Priya", groupId);
  await join("Priya", groupId);
  expect(await view("Priya", groupId)).toMatchObject({ hasTakenOver: false, yourExit: null });
  expect((await view("Rohan", groupId)).hasTakenOver).toBe(true);
  // Whoever started it can take it over as well, once they have left and come back.
  await leave("Rohan", groupId);
  expect((await view("Priya", groupId)).hasTakenOver).toBe(true);
});

test("REQ-20: old notifications hide who has asked from everyone who is not the organiser any more, also after a cancellation", async () => {
  const [handedOver, cancelled] = [await createForApproval("Priya"), await createForApproval("Priya", aDayLater(2))];
  await approve("Priya", await ask("Rohan", handedOver));
  await ask("Meera", cancelled);
  const whoAsked = async () => (await findNotifications(id("Priya"), new Date())).flatMap(({ kind, title }) => (kind === "asked" ? title.split(" asked")[0] : []));
  expect(await whoAsked()).toEqual(["Meera Iyer", "Rohan Mehta"]);
  await leave("Priya", cancelled);
  await leave("Priya", handedOver);
  // Back in, Priya is an ordinary member.
  await approve("Rohan", await ask("Priya", handedOver));
  expect(await whoAsked()).toEqual(["Someone", "Someone"]);
});

test("DEC-18: a handover does not wait for a successor who is busy with something else", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  await db.transaction(async (tx) => {
    await lockStudent(tx, id("Rohan"));
    await leave("Priya", groupId);
  });
  expect((await standing(groupId)).organiser).toBe("Rohan");
});

test("through the API: leaving, and being refused while signed out", async () => {
  const groupId = await groupOf(["Priya", "Rohan"]);
  const send = (headers = {}) =>
    leaveRoute(request(`/api/groups/${groupId}/leave`, { method: "POST", body: JSON.stringify({ seen: { booking: "not_booked", outcome: "seat" } }), headers }), { params: Promise.resolve({ id: groupId }) });
  const refused = await send();
  expect([refused.status, await refused.json()]).toEqual([401, { message: signedOut }]);
  const response = await send(await signedIn("Rohan"));
  expect([response.status, await response.json()]).toEqual([200, {}]);
  expect((await standing(groupId)).members).toEqual(["Priya"]);
  expect(await db.$count(requests)).toBe(0);
});
