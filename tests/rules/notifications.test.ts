import { inspect } from "node:util";
import { eq, sql } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { POST as readRoute } from "@/app/api/notifications/read/route";
import { GET as unreadRoute } from "@/app/api/notifications/unread/route";
import { signedOut } from "@/messages";
import { notificationKinds, wordsFor } from "@/rules/notifications";
import { day, hour } from "@/rules/time";
import { db } from "@/server/db";
import { groups, memberships, notifications, requests } from "@/server/db/schema";
import { findAskedGroups, findTrips } from "@/server/groups";
import { changeMembers, confirmStudent, notify } from "@/server/memberships";
import { countUnread, findNotifications, markAsRead } from "@/server/notifications";
import { demoAccounts } from "../../scripts/demo-accounts";
import { person } from "../steps/people";
import { approve, ask, create, createForApproval, join, reject, startEachTestInTheMorning, view, withdraw } from "./actions";
import { request, signedIn } from "./requests";
import { sampleTrip, withSpaces } from "./sample-trips";

startEachTestInTheMorning();

const { departsAt } = sampleTrip();
const firstName = (id: string | null) => demoAccounts.find((account) => account.id === id)?.name.split(" ")[0] ?? "";
const listOf = (name: string) => findNotifications(person(name).id, new Date());
const unreadOf = (name: string) => countUnread(person(name).id);

/** Who was told what since the last time, for example "Priya: asked Rohan". */
async function news() {
  const told = await db.delete(notifications).returning();
  return told.map(({ userId, kind, personId }) => `${firstName(userId)}: ${kind} ${firstName(personId)}`.trim()).sort();
}

test("TEST-75: exactly the people in the table of REQ-17 are told, one time each", async () => {
  const open = await create("Priya");
  expect(await news()).toEqual(["Priya: created"]);
  await join("Rohan", open);
  expect(await news()).toEqual(["Priya: new_member Rohan", "Rohan: joined"]);
  await join("Meera", open);
  expect(await news()).toEqual(["Meera: joined", "Priya: new_member Meera", "Rohan: new_member Meera"]);

  const [first, second] = [await createForApproval("Ananya"), await createForApproval("Vikram", { minutesLater: 30 })];
  expect(await news()).toEqual(["Ananya: created", "Vikram: created"]);
  const arjuns = await ask("Arjun", first);
  await ask("Arjun", second);
  expect(await news()).toEqual(["Ananya: asked Arjun", "Vikram: asked Arjun"]);
  // Ananya said yes herself. Vikram sees in his list that the request has ended, and that is all.
  await approve("Ananya", arjuns);
  expect(await news()).toEqual(["Arjun: approved Ananya"]);
  await approve("Ananya", await ask("Sneha", first));
  expect(await news()).toEqual(["Ananya: asked Sneha", "Arjun: new_member Sneha", "Sneha: approved Ananya"]);
  await reject("Ananya", await ask("Nikhil", first));
  expect(await news()).toEqual(["Ananya: asked Nikhil", "Nikhil: rejected Ananya"]);
  await ask("Karthik", first);
  await withdraw("Karthik", first);
  expect(await news()).toEqual(["Ananya: asked Karthik"]);
});

test("TEST-75: pressing a button twice tells nobody a second time", async () => {
  const [open, asked] = [await create("Priya"), await createForApproval("Ananya", { minutesLater: 24 * 60 })];
  await join("Rohan", open);
  const [rohans, meeras] = [await ask("Rohan", asked), await ask("Meera", asked)];
  const answer = async () => {
    await approve("Ananya", rohans);
    await reject("Ananya", meeras);
  };
  await news();
  await join("Rohan", open);
  await ask("Rohan", asked);
  expect(await news()).toEqual([]);
  await answer();
  expect(await news()).toEqual(["Meera: rejected Ananya", "Rohan: approved Ananya"]);
  await answer();
  expect(await news()).toEqual([]);
});

test("TEST-75: only the student learns which of their requests were withdrawn", async () => {
  const [asked, open] = [await createForApproval("Ananya"), await create("Priya")];
  await ask("Rohan", asked);
  await join("Rohan", open);
  expect((await listOf("Rohan"))[0]!.text).toContain("we cancelled your request to Ananya Rao");
  const [others] = await listOf("Priya");
  expect(others).toMatchObject({ title: "Rohan Mehta joined your cab" });
  expect(JSON.stringify(await listOf("Priya"))).not.toContain("Ananya");
  expect(await db.select({ from: notifications.withdrawnFrom }).from(notifications).where(eq(notifications.kind, "new_member"))).toEqual([{ from: [] }]);
});

test("TEST-76: an action that is refused tells nobody", async () => {
  const open = await create("Priya", { seats: 2 });
  const [asked, late] = [await createForApproval("Ananya"), await createForApproval("Vikram", { minutesLater: 30 })];
  await join("Meera", open);
  const rejected = await ask("Rohan", asked);
  await reject("Ananya", rejected);
  await ask("Rohan", late);
  await news();
  for (const action of [
    () => join("Rohan", open),
    () => join("Rohan", asked),
    () => ask("Rohan", asked),
    () => ask("Meera", asked),
    () => approve("Ananya", rejected),
    () => approve("Priya", rejected),
    () => withdraw("Rohan", asked),
    () => create("Meera"),
    // Refused at the very end, after the notifications were written.
    () => create("Rohan"),
  ]) {
    await expect(action()).rejects.toMatchObject({ status: expect.any(Number) });
    expect(await news()).toEqual([]);
  }
});

test("TEST-76: a change and its notifications are saved together, or not at all", async () => {
  const id = await create("Priya");
  await news();
  // Something fails after the student was told.
  const confirmed = changeMembers(async (tx) => {
    await confirmStudent(tx, person("Rohan").id, { ...sampleTrip(), id }, new Date());
    throw new Error("stopped");
  });
  await expect(confirmed).rejects.toThrow("stopped");
  expect(await news()).toEqual([]);

  // The notifications themselves cannot be saved.
  const asked = await createForApproval("Ananya");
  const meeras = await ask("Meera", asked);
  await db.execute(sql`alter table notifications rename to hidden_notifications`);
  try {
    for (const action of [
      () => join("Rohan", id),
      () => ask("Rohan", asked),
      () => approve("Ananya", meeras),
      () => reject("Ananya", meeras),
      () => create("Rohan"),
    ]) {
      await expect(action()).rejects.toMatchObject({ cause: { message: 'relation "notifications" does not exist' } });
    }
  } finally {
    await db.execute(sql`alter table hidden_notifications rename to notifications`);
  }
  expect(await db.$count(memberships)).toBe(2);
  expect(await db.$count(groups)).toBe(2);
  expect(await db.select({ status: requests.status }).from(requests)).toEqual([{ status: "waiting" }]);
});

test("TEST-77: the groups, the request with its end, the past trip, and what is unread are all there after signing in again", async () => {
  const past = await create("Rohan", { minutesLater: -24 * 60 });
  const [first, second] = [await create("Priya"), await create("Rohan", { minutesLater: 48 * 60 })];
  await join("Rohan", first);
  const asked = await createForApproval("Ananya", { minutesLater: 24 * 60 });
  const runningOut = await createForApproval("Meera", { direction: "to_campus" });
  await ask("Rohan", asked);
  await ask("Rohan", runningOut);

  // Signing in again creates a new session, and nothing else.
  await signedIn("Rohan");
  const trips = async (now: Date) => {
    const [{ upcoming, past }, waiting] = await Promise.all([findTrips(person("Rohan").id, now), findAskedGroups(person("Rohan").id, now)]);
    return {
      upcoming: upcoming.map(({ id }) => id),
      asked: waiting.map(({ id, state, endsAt }) => ({ id, state, endsAt })),
      past: past.map(({ id }) => id),
    };
  };
  const waitsUntil = (hoursLater: number) => ({ state: "waiting", endsAt: new Date(departsAt.getTime() + hoursLater * hour) });
  expect(await trips(new Date())).toEqual({
    upcoming: [first, second],
    asked: [{ id: runningOut, ...waitsUntil(-1) }, { id: asked, ...waitsUntil(23) }],
    past: [past],
  });
  expect(await unreadOf("Rohan")).toBe(3);

  // A request that ran out is shown until the group leaves, because nobody is told about it (REQ-7).
  const ranOut = { id: runningOut, state: "expired", endsAt: new Date(departsAt.getTime() - hour) };
  expect((await trips(new Date(departsAt.getTime() - hour))).asked).toEqual([ranOut, { id: asked, ...waitsUntil(23) }]);
  expect((await trips(departsAt)).asked).toEqual([{ id: asked, ...waitsUntil(23) }]);
  // Nor is a request in the list that has been answered.
  await withdraw("Rohan", asked);
  expect((await trips(departsAt)).asked).toEqual([]);
});

test("notifications come newest first, and each leads to its group", async () => {
  const id = await createForApproval("Priya");
  await reject("Priya", await ask("Meera", id));
  await approve("Priya", await ask("Rohan", id));
  expect(await listOf("Priya")).toMatchObject([
    { kind: "asked", title: "Rohan Mehta wants to join your cab", groupId: id, isRead: false, createdAt: expect.any(Date) },
    { kind: "asked", title: "Meera Iyer wants to join your cab", groupId: id },
    { kind: "created", title: "Your group is ready", groupId: id },
  ]);
  expect(await listOf("Rohan")).toMatchObject([{ kind: "approved", title: "Priya Nair accepted your request. You’re in!" }]);
  expect(await listOf("Meera")).toMatchObject([{ kind: "rejected", title: "Priya Nair declined your request" }]);
  expect(await listOf("Ananya")).toEqual([]);
});

test("a user marks only their own notifications as read, and only the ones they have seen", async () => {
  const id = await createForApproval("Priya");
  await ask("Rohan", id);
  await ask("Meera", id);
  expect([await unreadOf("Priya"), await unreadOf("Rohan")]).toEqual([3, 0]);
  const [newest, ...older] = await listOf("Priya");

  await markAsRead(person("Rohan").id, [newest!.id, ...older.map((each) => each.id)]);
  expect(await unreadOf("Priya")).toBe(3);
  await markAsRead(person("Priya").id, older.map((each) => each.id));
  expect(await unreadOf("Priya")).toBe(1);
  // They stay in the list.
  expect((await listOf("Priya")).map(({ isRead }) => isRead)).toEqual([false, true, true]);
  await markAsRead(person("Priya").id, []);
  expect(await unreadOf("Priya")).toBe(1);
});

test("through the API: marking notifications as read, and refusing what is not a list of them", async () => {
  await create("Priya");
  const [{ id } = { id: 0 }] = await listOf("Priya");
  const send = (body: unknown, headers = {}) =>
    readRoute(request("/api/notifications/read", { method: "POST", body: JSON.stringify(body), headers }));

  const refused = await send({ ids: [id] });
  expect([refused.status, await refused.json()]).toEqual([401, { message: signedOut }]);
  const headers = await signedIn("Priya");
  for (const wrong of [null, {}, { ids: id }, { ids: ["1"] }, { ids: [-1] }, { ids: [1.5] }, { ids: Array(1001).fill(1) }]) {
    expect((await send(wrong, headers)).status, JSON.stringify(wrong)?.slice(0, 20)).toBe(400);
  }
  expect(await unreadOf("Priya")).toBe(1);
  const response = await send({ ids: [id] }, headers);
  expect([response.status, await response.json()]).toEqual([200, {}]);
  expect(await unreadOf("Priya")).toBe(0);
});

test("someone who asks, takes it back, and asks again rings the bell of the organiser only once", async () => {
  const id = await createForApproval("Rohan");
  const asked = async () => (await listOf("Rohan")).filter(({ kind }) => kind === "asked");
  await ask("Priya", id);
  await ask("Meera", id);
  for (let round = 0; round < 3; round++) {
    await withdraw("Priya", id);
    await ask("Priya", id);
  }
  expect((await asked()).map(({ title, isRead }) => [title, isRead])).toEqual([
    ["Priya Nair wants to join your cab", false],
    ["Meera Iyer wants to join your cab", false],
  ]);
});

test("the bell gets the number for its own user, and nobody gets one while signed out", async () => {
  const id = await create("Priya");
  await join("Rohan", id);
  const unread = async (headers = {}) => {
    const response = await unreadRoute(request("/api/notifications/unread", { headers }));
    return [response.status, await response.json()];
  };
  expect(await unread(await signedIn("Priya"))).toEqual([200, { unread: 2 }]);
  expect(await unread(await signedIn("Ananya"))).toEqual([200, { unread: 0 }]);
  expect(await unread()).toEqual([401, { message: signedOut }]);
});

test("a notification says who, which cab, and what to do next", () => {
  const say = (kind: (typeof notificationKinds)[number], withdrawnFrom: string[] = [], group = sampleTrip(), now = departsAt.getTime() - 3 * day) => {
    const person = kind === "created" || kind === "joined" ? null : "Karthik Reddy";
    const { title, text } = wordsFor({ kind, person, group, withdrawnFrom }, new Date(now));
    return withSpaces(`${title} / ${text}`);
  };
  const cab = "Cab to Kempegowda International Airport, Fri 15 Jan, 11:45 pm.";
  expect(notificationKinds.map((kind) => say(kind))).toEqual([
    `Karthik Reddy wants to join your cab / ${cab}`,
    `Your group is ready / ${cab}`,
    `You’re in! / ${cab}`,
    `Karthik Reddy accepted your request. You’re in! / ${cab}`,
    `Karthik Reddy declined your request / ${cab} Try another group, or start your own.`,
    `Karthik Reddy joined your cab / ${cab}`,
  ]);
  const cancelled = (...from: string[]) => say("joined", from).replace(`You’re in! / ${cab} `, "");
  expect(cancelled("Divya Shetty")).toBe("You have a seat now, so we cancelled your request to Divya Shetty.");
  expect(cancelled("Divya Shetty", "Farhan Ali")).toBe("You have a seat now, so we cancelled your requests to Divya Shetty and Farhan Ali.");
  // Two groups of one organiser.
  expect(cancelled("Divya Shetty", "Divya Shetty")).toBe("You have a seat now, so we cancelled your requests to Divya Shetty.");

  // The words fit the day on which someone reads them, and nobody gets the night wrong.
  const early = sampleTrip({ minutesLater: 45 });
  const saidOn = (now: number) => say("created", [], early, now).replace("Your group is ready / Cab to Kempegowda International Airport, ", "");
  const leaves = early.departsAt.getTime();
  expect(saidOn(leaves - 3 * day)).toBe("Sat 16 Jan, 12:30 am. That’s late on Friday night.");
  expect(saidOn(leaves - 2 * hour)).toBe("tomorrow, Sat 16 Jan, 12:30 am. That’s late on Friday night.");
  expect(saidOn(leaves - 1)).toBe("today, Sat 16 Jan, 12:30 am. That’s late on Friday night.");
  expect(saidOn(leaves + day)).toBe("yesterday, Sat 16 Jan, 12:30 am.");
});

test("when the database fails, a page passes on the reason, but no names, places, or addresses", async () => {
  const id = await createForApproval("Rohan");
  await ask("Priya", id);
  const rohan = person("Rohan").id;
  const reads = {
    requests: [() => view("Rohan", id), () => findAskedGroups(rohan, new Date())],
    notifications: [() => listOf("Rohan"), () => unreadOf("Rohan")],
  };
  for (const [table, functions] of Object.entries(reads)) {
    const [name, hidden] = [sql.identifier(table), sql.identifier(`hidden_${table}`)];
    await db.execute(sql`alter table ${name} rename to ${hidden}`);
    try {
      for (const read of functions) {
        const error = await read().then(() => undefined, (reason) => reason);
        const logged = inspect(error, { depth: 9, showHidden: true });
        expect(logged).toContain(`relation "${table}" does not exist`);
        expect(logged).not.toMatch(new RegExp(`${rohan}|${id}|2027|params|Kempegowda|@`));
      }
    } finally {
      await db.execute(sql`alter table ${hidden} rename to ${name}`);
    }
  }
});

test("telling nobody is fine", async () => {
  const id = await create("Priya");
  await news();
  await db.transaction((tx) => notify(tx, [], { kind: "new_member", groupId: id }));
  vi.setSystemTime(departsAt);
  expect(await news()).toEqual([]);
});
