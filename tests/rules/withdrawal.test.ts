import { and, eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { POST as createRoute } from "@/app/api/groups/route";
import { hour, toIndianTime } from "@/rules/time";
import { db } from "@/server/db";
import { groups, memberships, notifications, requests } from "@/server/db/schema";
import { person } from "../steps/people";
import {
  approve,
  ask,
  clash,
  create,
  createForApproval,
  expectNoMixUp,
  join,
  membersOf,
  noLongerActive,
  race,
  requestsOf,
  startEachTestInTheMorning,
  untilSomeoneWaits,
  view,
} from "./actions";
import { request, signedIn } from "./requests";
import { airport, moved, sampleTrip } from "./sample-trips";

startEachTestInTheMorning();

const rohan = person("Rohan");
const aDayLater = (days: number) => ({ minutesLater: days * 24 * 60 });
/** How many seats Rohan has for the trip on this day. */
const seatsOfRohan = (...groupIds: string[]) =>
  Promise.all(groupIds.map(membersOf)).then((members) => members.flat().filter((id) => id === rohan.id).length);

/** What Rohan was told, the oldest first. */
const toldRohan = () =>
  db
    .select({ kind: notifications.kind, groupId: notifications.groupId, withdrawnFrom: notifications.withdrawnFrom })
    .from(notifications)
    .where(eq(notifications.userId, rohan.id))
    .orderBy(notifications.id);

test("TEST-41: once one organiser says yes, the student's other requests for the trip are withdrawn, and one notification says so", async () => {
  const [first, second, third] = [
    await createForApproval("Priya"),
    await createForApproval("Ananya", { minutesLater: 60 }),
    await createForApproval("Meera", { place: moved(airport, { north: 1.5 }), minutesLater: -60 }),
  ];
  await ask("Rohan", first);
  const accepted = await ask("Rohan", second);
  await ask("Rohan", third);
  await ask("Arjun", third);
  await approve("Ananya", accepted);

  expect(await requestsOf("Rohan")).toEqual(["withdrawn", "approved", "withdrawn"]);
  expect((await view("Priya", first)).requests).toMatchObject([{ name: "Rohan Mehta", state: "withdrawn", email: null }]);
  expect((await view("Meera", third)).requests).toMatchObject([{ name: "Rohan Mehta", state: "withdrawn" }, { name: "Arjun Menon", state: "waiting" }]);
  const [told, ...more] = await toldRohan();
  expect(told).toEqual({ kind: "approved", groupId: second, withdrawnFrom: expect.arrayContaining([first, third]) });
  expect(told!.withdrawnFrom).toHaveLength(2);
  expect(more).toEqual([]);
  await expectNoMixUp();
});

test("TEST-41: the same happens when the student joins an open group", async () => {
  const [asked, open] = [await createForApproval("Priya"), await create("Ananya", { minutesLater: 30 })];
  await ask("Rohan", asked);
  await join("Rohan", open);
  expect(await requestsOf("Rohan")).toEqual(["withdrawn"]);
  expect(await toldRohan()).toEqual([{ kind: "joined", groupId: open, withdrawnFrom: [asked] }]);
  await expectNoMixUp();
});

test("TEST-42: requests for the way back, for a place 10 km away, and for the day after keep waiting", async () => {
  const [accepted, ...others] = [
    await createForApproval("Priya"),
    await createForApproval("Ananya", { direction: "to_campus" }),
    await createForApproval("Meera", { place: moved(airport, { east: 10 }) }),
    await createForApproval("Arjun", aDayLater(1)),
  ];
  const request = await ask("Rohan", accepted!);
  for (const id of others) await ask("Rohan", id);
  await approve("Priya", request);
  expect(await requestsOf("Rohan")).toEqual(["approved", "waiting", "waiting", "waiting"]);
  expect(await toldRohan()).toEqual([{ kind: "approved", groupId: accepted, withdrawnFrom: [] }]);
});

test("requests that have run out, and those of other students, stay as they are", async () => {
  const [early, late] = [await createForApproval("Priya"), await createForApproval("Ananya", { minutesLater: 120 })];
  await ask("Rohan", early);
  const request = await ask("Rohan", late);
  await ask("Meera", late);
  vi.setSystemTime(sampleTrip().departsAt.getTime() - hour);
  await approve("Ananya", request);
  // The first one had expired by then, so nothing was withdrawn. It says so, too.
  expect(await requestsOf("Rohan")).toEqual(["waiting", "approved"]);
  expect((await view("Rohan", early)).yourRequest!.state).toBe("expired");
  expect(await toldRohan()).toEqual([{ kind: "approved", groupId: late, withdrawnFrom: [] }]);
  expect(await requestsOf("Meera")).toEqual(["waiting"]);
});

test("a request that someone else ends at the very same moment is not withdrawn, and the student is not told that it was", async () => {
  const [asked, open] = [await createForApproval("Priya"), await create("Ananya")];
  await ask("Rohan", asked);
  let joining: Promise<void>;
  // As if the organiser started to book. That ends the requests of a group without locking the students (DEC-18).
  await db.transaction(async (tx) => {
    await tx.update(requests).set({ status: "closed" });
    joining = join("Rohan", open);
    await untilSomeoneWaits();
  });
  await joining!;
  expect(await requestsOf("Rohan")).toEqual(["closed"]);
  expect(await toldRohan()).toEqual([{ kind: "joined", groupId: open, withdrawnFrom: [] }]);
});

test("TEST-43: when two organisers approve a student at the same moment, one of them gets the student, and the other is told", async () => {
  for (let round = 0; round < 20; round++) {
    const day = round * 24 * 60;
    const [first, second] = [await createForApproval("Priya", { minutesLater: day }), await createForApproval("Ananya", { minutesLater: day + 45 })];
    const [forPriya, forAnanya] = [await ask("Rohan", first), await ask("Rohan", second)];
    const { done, refused } = await race(round, () => approve("Priya", forPriya), () => approve("Ananya", forAnanya));
    expect(done).toHaveLength(1);
    expect(refused).toMatchObject([noLongerActive]);
    expect(await seatsOfRohan(first, second)).toBe(1);
    await expectNoMixUp();
  }
});

test("TEST-44: a student who joins one group while they are approved in another one gets one of the two", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const day = round * 24 * 60;
    const [asked, open] = [await createForApproval("Priya", { minutesLater: day }), await create("Ananya", { minutesLater: day + 45 })];
    const rohans = await ask("Rohan", asked);
    const { done, refused } = await race(round, () => approve("Priya", rohans), () => join("Rohan", open));
    expect(done).toHaveLength(1);
    const wasApproved = (await membersOf(asked)).includes(rohan.id);
    outcomes.add(wasApproved ? "approved" : "joined");
    // The student is led to the group that they are in now. The organiser only learns that the request has ended.
    expect(refused).toMatchObject([wasApproved ? clash(asked) : noLongerActive]);
    expect(await seatsOfRohan(asked, open)).toBe(1);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["approved", "joined"]);
});

test("the same goes for a student who starts a group while they are approved in another one", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const day = round * 24 * 60;
    const asked = await createForApproval("Priya", { minutesLater: day });
    const rohans = await ask("Rohan", asked);
    const start = () => create("Rohan", { minutesLater: day + 45, requestsToWithdraw: 1 });
    const { done, refused } = await race(round, () => approve("Priya", rohans), start);
    expect(done).toHaveLength(1);
    const wasApproved = (await membersOf(asked)).includes(rohan.id);
    outcomes.add(wasApproved ? "approved" : "created");
    expect(refused).toMatchObject([wasApproved ? clash(asked) : noLongerActive]);
    // If starting the group was refused, nothing of it is left behind.
    const started = (await toldRohan()).filter(({ kind }) => kind === "created");
    expect(await db.$count(groups)).toBe(round + 1 + started.length);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["approved", "created"]);
});

test("TEST-45: a student who asks another group while they are being confirmed for that trip is not left waiting", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const day = round * 24 * 60;
    const [asked, open, another] = [
      await createForApproval("Priya", { minutesLater: day }),
      await create("Ananya", { minutesLater: day + 30 }),
      await createForApproval("Meera", { minutesLater: day + 60 }),
    ];
    const rohans = await ask("Rohan", asked);
    // Confirmed by a yes in one half of the rounds, and by joining in the other.
    const isApproved = round % 4 < 2;
    const confirm = isApproved ? () => approve("Priya", rohans) : () => join("Rohan", open);
    const { refused } = await race(round, confirm, () => ask("Rohan", another));

    // Either the new request came first and was withdrawn, or it came too late and was refused.
    for (const reason of refused) expect(reason).toMatchObject({ status: 409, more: { yourGroups: [isApproved ? asked : open] } });
    outcomes.add(refused.length === 0 ? "withdrawn" : "refused");
    expect(await seatsOfRohan(asked, open, another)).toBe(1);
    expect(await db.$count(requests, and(eq(requests.userId, rohan.id), eq(requests.status, "waiting")))).toBe(0);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["refused", "withdrawn"]);
});

test("TEST-46: a student with requests waiting is told how many they give up before they start a group", async () => {
  const [first, second] = [await createForApproval("Priya"), await createForApproval("Ananya", { minutesLater: 30 })];
  const otherTrip = await createForApproval("Meera", aDayLater(1));
  await ask("Rohan", first);
  const before = [await db.$count(groups), await db.$count(memberships), await db.$count(notifications)];
  await expect(create("Rohan")).rejects.toMatchObject({
    status: 409,
    message: "You’re still waiting to hear from 1 group for this trip. If you start your own, we’ll cancel that request.",
    more: { requestsToWithdraw: 1 },
  });
  // Nothing has happened yet.
  expect([await db.$count(groups), await db.$count(memberships), await db.$count(notifications)]).toEqual(before);
  expect(await requestsOf("Rohan")).toEqual(["waiting"]);

  // One more than they agreed to, so they are asked again.
  await ask("Rohan", second);
  await ask("Rohan", otherTrip);
  await expect(create("Rohan", { requestsToWithdraw: 1 })).rejects.toMatchObject({
    message: "You’re still waiting to hear from 2 groups for this trip. If you start your own, we’ll cancel those requests.",
    more: { requestsToWithdraw: 2 },
  });

  const id = await create("Rohan", { requestsToWithdraw: 2 });
  expect(await membersOf(id)).toEqual([rohan.id]);
  expect(await requestsOf("Rohan")).toEqual(["withdrawn", "withdrawn", "waiting"]);
  const [told, ...more] = await toldRohan();
  expect(told).toEqual({ kind: "created", groupId: id, withdrawnFrom: expect.arrayContaining([first, second]) });
  expect(more).toEqual([]);
  await expectNoMixUp();
});

test("TEST-46: the form gets the number from the API, and sends it back to go ahead", async () => {
  await ask("Rohan", await createForApproval("Priya"));
  const headers = await signedIn("Rohan");
  const { departsAt, ...trip } = sampleTrip();
  const form = { ...trip, departure: toIndianTime(departsAt), seats: 3 };
  const send = (body: object) => createRoute(request("/api/groups", { method: "POST", body: JSON.stringify(body), headers }));

  const question = await send(form);
  expect(question.status).toBe(409);
  const { message, ...more } = await question.json();
  expect(message).toContain("1 group");
  expect(more).toEqual({ requestsToWithdraw: 1 });
  expect((await send({ ...form, ...more })).status).toBe(201);
  expect(await requestsOf("Rohan")).toEqual(["withdrawn"]);
});
