import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/groups/[id]/ask/route";
import { POST as joinRoute } from "@/app/api/groups/[id]/join/route";
import { POST as withdrawRoute } from "@/app/api/groups/[id]/withdraw/route";
import { POST as createRoute } from "@/app/api/groups/route";
import { POST as approveRoute } from "@/app/api/requests/[id]/approve/route";
import { POST as rejectRoute } from "@/app/api/requests/[id]/reject/route";
import { noSeatForNow, signedOut } from "@/messages";
import { hour, toIndianTime } from "@/rules/time";
import { db } from "@/server/db";
import { groups, memberships, notifications, requests } from "@/server/db/schema";
import { searchGroups } from "@/server/groups";
import { membership } from "@/server/memberships";
import { person } from "../steps/people";
import {
  approve,
  ask,
  atOnce,
  create,
  createForApproval,
  expectNoMixUp,
  full,
  join,
  membersOf,
  noLongerActive,
  race,
  reject,
  requestsOf,
  startEachTestInTheMorning,
  view,
  withdraw,
} from "./actions";
import { request, signedIn } from "./requests";
import { sampleTrip } from "./sample-trips";

startEachTestInTheMorning();

const { departsAt } = sampleTrip();
const [priya, rohan, ananya] = [person("Priya"), person("Rohan"), person("Ananya")];
const aDayLater = (days: number) => ({ minutesLater: days * 24 * 60 });
const saidNo = { status: 409, message: "Your request for this ride was declined, so you can’t send another one." };

test("TEST-29: the organiser sees who asks, and once they say yes, the student has a seat", async () => {
  const id = await createForApproval("Priya");
  const rohans = await ask("Rohan", id);
  expect(await view("Rohan", id)).toMatchObject({
    joining: "approval",
    isMember: false,
    yourRequest: { state: "waiting", endsAt: new Date(departsAt.getTime() - hour) },
  });
  expect((await view("Priya", id)).requests).toEqual([
    { id: Number(rohans), state: "waiting", name: "Rohan Mehta", email: rohan.email },
  ]);
  expect(await membersOf(id)).toEqual([priya.id]);

  await approve("Priya", rohans);
  expect(await membersOf(id)).toEqual([priya.id, rohan.id]);
  expect(await view("Rohan", id)).toMatchObject({ isMember: true, members: 2, yourRequest: { state: "approved" } });
  expect((await view("Priya", id)).requests).toEqual([{ id: Number(rohans), state: "approved", name: "Rohan Mehta", email: null }]);
  await expectNoMixUp();
});

test("REQ-20: only the organiser sees who asks to join, not even another member or an administrator does", async () => {
  const id = await createForApproval("Priya");
  await approve("Priya", await ask("Meera", id));
  await ask("Rohan", id);
  expect(JSON.stringify(await view("Priya", id))).toContain(rohan.email);
  for (const name of ["Meera", "Ananya", "Latha", "Rohan"]) {
    const seen = await view(name, id);
    expect(seen.requests, name).toBeNull();
    expect(JSON.stringify(seen), name).not.toMatch(/Rohan|rohan/);
  }
});

test("TEST-30: nobody can join an approval-based group directly", async () => {
  const id = await createForApproval("Priya");
  const refusal = { status: 409, message: "You need to send a request to join this ride." };
  await expect(join("Rohan", id)).rejects.toMatchObject(refusal);
  // Not even while the request waits.
  await ask("Rohan", id);
  await expect(join("Rohan", id)).rejects.toMatchObject(refusal);
  expect(await membersOf(id)).toEqual([priya.id]);
});

test("nobody has to ask an open group, and a group is open if nothing else was chosen", async () => {
  const id = await create("Priya");
  expect((await view("Rohan", id)).joining).toBe("open");
  await expect(ask("Rohan", id)).rejects.toMatchObject({ status: 409, message: "No request needed. You can join this ride right away." });
  expect(await requestsOf("Rohan")).toEqual([]);
});

test("TEST-31: a no from one organiser leaves the other requests alone", async () => {
  const [first, second, third] = [await createForApproval("Priya"), await createForApproval("Ananya"), await createForApproval("Meera")];
  const rejected = await ask("Rohan", first);
  await ask("Rohan", second);
  await ask("Rohan", third);
  await reject("Priya", rejected);
  expect(await requestsOf("Rohan")).toEqual(["rejected", "waiting", "waiting"]);
  expect((await view("Rohan", first)).yourRequest).toMatchObject({ state: "rejected" });
  expect((await view("Priya", first)).requests).toMatchObject([{ state: "rejected", name: "Rohan Mehta", email: null }]);
  expect(await membersOf(first)).toEqual([priya.id]);
});

test("TEST-32: a full group takes nobody else, but whoever waits already can still get a seat that becomes free", async () => {
  const id = await createForApproval("Priya", { seats: 2 });
  const [rohans, ananyas] = [await ask("Rohan", id), await ask("Ananya", id)];
  await approve("Priya", rohans);
  await expect(approve("Priya", ananyas)).rejects.toMatchObject({
    status: 409,
    message: noSeatForNow,
  });
  for (const name of ["Meera", "Ananya"]) await expect(ask(name, id)).rejects.toMatchObject(full);
  expect([await requestsOf("Meera"), await requestsOf("Ananya")]).toEqual([[], ["waiting"]]);
  expect(await membersOf(id)).toEqual([priya.id, rohan.id]);

  await db.update(groups).set({ seats: 3 });
  await approve("Priya", ananyas);
  expect(await membersOf(id)).toEqual([priya.id, rohan.id, ananya.id]);
  await expectNoMixUp();
});

test("TEST-33: after a no, a student cannot ask again. After withdrawing, they can", async () => {
  const id = await createForApproval("Priya");
  await reject("Priya", await ask("Rohan", id));
  await expect(ask("Rohan", id)).rejects.toMatchObject(saidNo);

  await ask("Ananya", id);
  await withdraw("Ananya", id);
  expect((await view("Ananya", id)).yourRequest).toMatchObject({ state: "withdrawn" });
  await approve("Priya", await ask("Ananya", id));
  expect(await requestsOf("Ananya")).toEqual(["withdrawn", "approved"]);

  // The same goes for a request that ended because the organiser started to book, and then stopped.
  await ask("Meera", id);
  await db.update(requests).set({ status: "closed" }).where(eq(requests.userId, person("Meera").id));
  await ask("Meera", id);
  expect(await requestsOf("Meera")).toEqual(["closed", "waiting"]);
  expect(await requestsOf("Rohan")).toEqual(["rejected"]);
});

test("the organiser sees a student who withdrew and asked again only once, and in the same place as before", async () => {
  const id = await createForApproval("Priya");
  await ask("Rohan", id);
  await ask("Ananya", id);
  await withdraw("Rohan", id);
  const seen = async () => (await view("Priya", id)).requests!.map(({ name, state, email }) => [name, state, email]);
  // Whoever is not asking any more does not have to show their email address.
  expect(await seen()).toEqual([["Rohan Mehta", "withdrawn", null], ["Ananya Rao", "waiting", ananya.email]]);
  await ask("Rohan", id);
  expect(await seen()).toEqual([["Rohan Mehta", "waiting", rohan.email], ["Ananya Rao", "waiting", ananya.email]]);
});

test("TEST-34: pressing the button to ask twice quickly gives one request, and both answers say that it worked", async () => {
  for (let round = 0; round < 15; round++) {
    const id = await createForApproval("Priya", aDayLater(round));
    const { refused } = await atOnce([() => ask("Rohan", id), () => ask("Rohan", id), () => ask("Rohan", id)]);
    expect(refused).toEqual([]);
    expect(await db.$count(requests, eq(requests.groupId, id))).toBe(1);
    expect(await db.$count(notifications, eq(notifications.kind, "asked"))).toBe(round + 1);
  }
  await expectNoMixUp();
});

test("TEST-35: when two students are approved for the last seat at the same moment, one gets it, and the other keeps waiting", async () => {
  for (let round = 0; round < 20; round++) {
    const id = await createForApproval("Priya", { seats: 2, ...aDayLater(round) });
    const [rohans, ananyas] = [await ask("Rohan", id), await ask("Ananya", id)];
    const { done, refused } = await race(round, () => approve("Priya", rohans), () => approve("Priya", ananyas));
    expect(done).toHaveLength(1);
    expect(refused).toMatchObject([{ status: 409, message: noSeatForNow }]);
    expect(await membersOf(id)).toHaveLength(2);
    const left = await db.select().from(requests).where(eq(requests.groupId, id)).orderBy(requests.status);
    expect(left.map(({ status }) => status)).toEqual(["waiting", "approved"]);
    await expectNoMixUp();
  }
});

test("TEST-36: when a request is approved and rejected at the same moment, only one of the two counts", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const id = await createForApproval("Priya", aDayLater(round));
    const rohans = await ask("Rohan", id);
    const { done, refused } = await race(round, () => approve("Priya", rohans), () => reject("Priya", rohans));
    expect(done).toHaveLength(1);

    const { state } = (await view("Rohan", id)).yourRequest!;
    outcomes.add(state);
    expect(refused).toMatchObject([{ status: 409, message: `You’ve already ${state === "approved" ? "accepted" : "declined"} this request.` }]);
    expect(await membersOf(id)).toEqual(state === "approved" ? [priya.id, rohan.id] : [priya.id]);
    await expectNoMixUp();
  }
  // Both have to win now and then, or this test would prove only half of it.
  expect([...outcomes].sort()).toEqual(["approved", "rejected"]);
});

test("an organiser can give the same answer again, for example when the first reply got lost, but not the opposite one", async () => {
  const id = await createForApproval("Priya");
  const [rohans, ananyas] = [await ask("Rohan", id), await ask("Ananya", id)];
  for (let press = 0; press < 2; press++) {
    await approve("Priya", rohans);
    await reject("Priya", ananyas);
  }
  expect(await membersOf(id)).toEqual([priya.id, rohan.id]);
  await expect(reject("Priya", rohans)).rejects.toMatchObject({ status: 409, message: "You’ve already accepted this request." });
  await expect(approve("Priya", ananyas)).rejects.toMatchObject({ status: 409, message: "You’ve already declined this request." });
  expect([await requestsOf("Rohan"), await requestsOf("Ananya")]).toEqual([["approved"], ["rejected"]]);
  // Nobody else learns that there is such a request.
  for (const answer of [approve, reject]) await expect(answer("Rohan", rohans)).rejects.toMatchObject({ status: 404 });
  await expectNoMixUp();
});

test("an answer is about the student, also when they took the request back and asked again in the meantime", async () => {
  const id = await createForApproval("Priya");
  for (const [answer, name, outcome] of [[approve, "Rohan", "approved"], [reject, "Ananya", "rejected"]] as const) {
    // The page of the organiser still shows the first request.
    const first = await ask(name, id);
    await withdraw(name, id);
    await ask(name, id);
    await answer("Priya", first);
    expect(await requestsOf(name)).toEqual(["withdrawn", outcome]);
  }
  expect(await membersOf(id)).toHaveLength(2);
});

test("a student who withdraws at the moment of a yes either has the seat or not, and learns which", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const id = await createForApproval("Priya", aDayLater(round));
    const rohans = await ask("Rohan", id);
    const { done, refused } = await race(round, () => approve("Priya", rohans), () => withdraw("Rohan", id));
    expect(done).toHaveLength(1);
    const { isMember, yourRequest } = await view("Rohan", id);
    outcomes.add(yourRequest!.state);
    expect(isMember).toBe(yourRequest!.state === "approved");
    const tooLate = { status: 409, message: "Too late to cancel. Your request has already been accepted." };
    expect(refused).toMatchObject([isMember ? tooLate : noLongerActive]);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["approved", "withdrawn"]);
});

test("TEST-47: someone in a group for the journey cannot ask another one, and is led to their own", async () => {
  const [yours, other] = [await create("Rohan"), await createForApproval("Priya", { minutesLater: 60 })];
  await expect(ask("Rohan", other)).rejects.toMatchObject({
    status: 409,
    message: "You already have a ride for this trip. To send a request here, leave your current ride first.",
    more: { yourGroups: [yours] },
  });
  expect(await requestsOf("Rohan")).toEqual([]);
  // Whoever is in the group already has what they want, and so has its organiser.
  await approve("Priya", await ask("Meera", other));
  await ask("Meera", other);
  await ask("Priya", other);
  expect(await db.$count(requests)).toBe(1);
});

test("TEST-66: at the closing time, a request runs out, and nobody can answer or withdraw it any more", async () => {
  const id = await createForApproval("Priya");
  const rohans = await ask("Rohan", id);
  const closing = departsAt.getTime() - hour;
  expect((await view("Rohan", id, new Date(closing - 1))).yourRequest!.state).toBe("waiting");

  for (const time of [closing, departsAt.getTime()]) {
    vi.setSystemTime(time);
    expect((await view("Rohan", id)).yourRequest!.state).toBe("expired");
    expect((await view("Priya", id)).requests).toMatchObject([{ name: "Rohan Mehta", state: "expired", email: null }]);
    const ranOut = { status: 409, message: "This request has expired." };
    for (const action of [() => approve("Priya", rohans), () => reject("Priya", rohans), () => withdraw("Rohan", id)]) {
      await expect(action()).rejects.toMatchObject(ranOut);
    }
    await expect(ask("Rohan", id)).rejects.toMatchObject({ status: 409 });
  }
  // It is worked out from the clock, and never saved (DEC-20).
  expect(await requestsOf("Rohan")).toEqual(["waiting"]);
  expect(await membersOf(id)).toEqual([priya.id]);
});

test("TEST-11: only the organiser can answer a request. For everyone else, it is as if there were none", async () => {
  const id = await createForApproval("Priya");
  await approve("Priya", await ask("Meera", id));
  const rohans = await ask("Rohan", id);
  const others = ["Rohan", "Meera", "Ananya", "Latha"];
  const before = await db.select().from(requests).orderBy(requests.id);
  for (const answer of [approve, reject]) {
    for (const name of others) {
      const refusals = [rohans, "123456789"].map((anyId) => answer(name, anyId).catch(({ status, message }) => ({ status, message })));
      const [real, madeUp] = await Promise.all(refusals);
      expect(real, name).toMatchObject({ status: 404 });
      expect(real, name).toEqual(madeUp);
    }
  }
  expect(await db.select().from(requests).orderBy(requests.id)).toEqual(before);
  expect(await membersOf(id)).toEqual([priya.id, person("Meera").id]);
});

test("a request that does not exist cannot be answered, whatever is in the address", async () => {
  for (const id of ["", "0", "-1", "1.5", "1e3", " 1", "🚕", "9".repeat(30), "NaN", "undefined"]) {
    await expect(approve("Priya", id), id).rejects.toMatchObject({ status: 404 });
    await expect(reject("Priya", id), id).rejects.toMatchObject({ status: 404 });
  }
  await expect(ask("Rohan", "no-such-group")).rejects.toMatchObject({ status: 404 });
  await expect(withdraw("Rohan", "no-such-group")).rejects.toMatchObject({ status: 409 });
});

test("only the student's own request can be withdrawn, and only once", async () => {
  const id = await createForApproval("Priya");
  await ask("Rohan", id);
  const notWaiting = { status: 409, message: "This request is already closed, so there’s nothing to cancel." };
  await expect(withdraw("Ananya", id)).rejects.toMatchObject(notWaiting);
  expect(await requestsOf("Rohan")).toEqual(["waiting"]);
  await withdraw("Rohan", id);
  await expect(withdraw("Rohan", id)).rejects.toMatchObject(notWaiting);
});

test("TEST-22: a group that said no to a student is not found by them, but by everyone else", async () => {
  const [saysNo, waits, withdrawn] = [await createForApproval("Priya"), await createForApproval("Ananya"), await createForApproval("Meera")];
  const rohans = await ask("Rohan", saysNo);
  await ask("Rohan", waits);
  await ask("Rohan", withdrawn);
  await withdraw("Rohan", withdrawn);
  await reject("Priya", rohans);

  const found = async (name: string) => (await searchGroups(person(name).id, sampleTrip(), new Date())).close;
  expect((await found("Rohan")).map(({ id }) => id).sort()).toEqual([waits, withdrawn].sort());
  expect(await found("Vikram")).toHaveLength(3);
  // Each result says how the group is joined.
  await create("Vikram", { minutesLater: 30 });
  expect((await found("Rohan")).map(({ joining }) => joining).sort()).toEqual(["approval", "approval", "open"]);
});

test("if a student who asks ever has a seat elsewhere, the organiser cannot confirm them, and does not learn about it", async () => {
  const [asked, elsewhere] = [await createForApproval("Priya"), await create("Ananya")];
  const rohans = await ask("Rohan", asked);
  // Saved without any of our checks, because the app itself would have withdrawn the request.
  await db.insert(memberships).values(membership(rohan.id, { ...sampleTrip(), id: elsewhere }));
  const error = await approve("Priya", rohans).catch((reason) => reason);
  expect(error).toMatchObject(noLongerActive);
  // "yourGroups" would name the other group.
  expect(error.more).toEqual({});
  expect(await membersOf(asked)).toEqual([priya.id]);
});

test("the database itself refuses a second waiting request of one student in one group", async () => {
  const id = await createForApproval("Priya");
  await ask("Rohan", id);
  const saveDirectly = (values: Partial<typeof requests.$inferInsert> = {}) =>
    db.insert(requests).values({ groupId: id, userId: rohan.id, ...values });
  const refused = { cause: { code: "23505", constraint: "one_waiting_request_per_group" } };
  await expect(saveDirectly()).rejects.toMatchObject(refused);
  // Requests that have ended, other students, and other groups do not count.
  await saveDirectly({ status: "withdrawn" });
  await saveDirectly({ userId: ananya.id });
  await saveDirectly({ groupId: await createForApproval("Meera") });
  // Nor can an old one be brought back.
  await expect(db.update(requests).set({ status: "waiting" }).where(eq(requests.status, "withdrawn"))).rejects.toMatchObject(refused);
});

/** Sends a button of a page the way the browser does. */
type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
const press = (route: Route, id: string, headers = {}) =>
  route(request(`/api/anything/${id}`, { method: "POST", headers }), { params: Promise.resolve({ id }) });

test("through the API: create an approval-based group, ask, withdraw, ask again, say yes, and say no", async () => {
  const [organiser, student, another] = [await signedIn("Priya"), await signedIn("Rohan"), await signedIn("Ananya")];
  const { departsAt: at, ...trip } = sampleTrip();
  const form = { ...trip, departure: toIndianTime(at), seats: 4, joining: "approval" };
  const send = (body: object) => createRoute(request("/api/groups", { method: "POST", body: JSON.stringify(body), headers: organiser }));

  const wrong = await send({ ...form, joining: "invite" });
  expect(wrong.status).toBe(400);
  expect(await wrong.json()).toMatchObject({ problems: { joining: "Choose who can join." } });
  const { id } = await (await send(form)).json();
  expect(await db.select({ joining: groups.joining }).from(groups)).toEqual([{ joining: "approval" }]);

  // TEST-30, straight to the API.
  const joined = await press(joinRoute, id, student);
  expect([joined.status, await joined.json()]).toEqual([409, { message: "You need to send a request to join this ride." }]);

  for (const [route, headers] of [[askRoute, student], [withdrawRoute, student], [askRoute, student], [askRoute, another]] as const) {
    const response = await press(route, id, headers);
    expect([response.status, await response.json()]).toEqual([200, {}]);
  }
  const [rohans, ananyas] = (await view("Priya", id)).requests!.map((each) => String(each.id));
  expect((await press(approveRoute, rohans!, student)).status).toBe(404);
  expect((await press(approveRoute, rohans!, organiser)).status).toBe(200);
  expect((await press(rejectRoute, ananyas!, organiser)).status).toBe(200);
  const again = await press(askRoute, id, another);
  expect([again.status, await again.json()]).toEqual([409, { message: saidNo.message }]);
  expect(await membersOf(id)).toEqual([priya.id, rohan.id]);
});

test("TEST-3: signed out, nobody can ask, withdraw, or answer", async () => {
  const id = await createForApproval("Priya");
  const rohans = await ask("Rohan", id);
  for (const [route, address] of [[askRoute, id], [withdrawRoute, id], [approveRoute, rohans], [rejectRoute, rohans]] as const) {
    const response = await press(route, address);
    expect([response.status, await response.json()]).toEqual([401, { message: signedOut }]);
  }
  expect(await requestsOf("Rohan")).toEqual(["waiting"]);
});
