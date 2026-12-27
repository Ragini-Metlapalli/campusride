import { expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/groups/[id]/ask/route";
import { POST as joinRoute } from "@/app/api/groups/[id]/join/route";
import { POST as createRoute } from "@/app/api/groups/route";
import { hour, minute, toIndianTime } from "@/rules/time";
import { db } from "@/server/db";
import { groups } from "@/server/db/schema";
import { detailsOf } from "@/server/details";
import {
  approve,
  ask,
  atOnce,
  book,
  cancel,
  change,
  create,
  createForApproval,
  expectNoMixUp,
  groupOf,
  join,
  leave,
  namesIn,
  news,
  race,
  remove,
  requestsOf,
  saved,
  startEachTestInTheMorning,
  switchTo,
  view,
} from "./actions";
import { request, signedIn } from "./requests";
import { sampleTrip } from "./sample-trips";

/* Giving up one ride for another one in one step (REQ-9), and details that change in the meantime (DEC-17). */
startEachTestInTheMorning();

const { departsAt } = sampleTrip();
/** What a member reads who only gives up their seat. */
const justASeat = { booking: "not_booked", outcome: "seat" } as const;
const rideGone = "You’re not in your other ride any more. Do you still want to join this one?";
const aDayLater = (days: number, minutes = 0) => ({ minutesLater: days * 24 * 60 + minutes });

test("TEST-49: a member, an organiser with members, and one who is alone switch in one step, and everyone concerned is told", async () => {
  const target = await create("Vikram", { minutesLater: 30, seats: 6 });
  const [first, second, alone] = [await groupOf(["Priya", "Rohan"]), await groupOf(["Meera", "Arjun"]), await create("Sneha")];
  await news();
  await switchTo("Rohan", target, first);
  expect(await news()).toEqual(["Priya: left Rohan", "Rohan: joined", "Vikram: new_member Rohan"]);
  await switchTo("Meera", target, second);
  expect(await news()).toEqual(["Arjun: took_over Meera", "Meera: joined", "Rohan: new_member Meera", "Vikram: new_member Meera"]);
  await switchTo("Sneha", target, alone);
  expect((await saved(alone)).status).toBe("cancelled");
  expect(await namesIn(target)).toEqual(["Vikram", "Rohan", "Meera", "Sneha"]);
  expect([await namesIn(first), await namesIn(second)]).toEqual([["Priya"], ["Arjun"]]);
});

test("without having agreed, nobody loses a ride", async () => {
  const [ride, target] = [await groupOf(["Priya", "Rohan"]), await create("Vikram", { minutesLater: 30 })];
  await expect(join("Rohan", target)).rejects.toMatchObject({ status: 409, message: "You already have a ride for this trip.", more: { yourGroups: [ride] } });
  await expect(join("Rohan", target, { leaving: [] })).rejects.toMatchObject({
    message: expect.stringMatching(
      /^You’ll leave your current ride with Priya Nair \(today, Fri.15.Jan, 11:45.pm\) and join this one\. Do you still want to switch\?$/,
    ),
    more: { agree: { leaving: [{ id: ride, seen: justASeat }] } },
  });
  // Nor a ride that has nothing to do with it.
  const another = await groupOf(["Meera", "Rohan"], aDayLater(3));
  await expect(switchTo("Rohan", target, ride, another)).rejects.toMatchObject({ status: 409 });
  await expect(switchTo("Rohan", target, "no-such-group", ride)).rejects.toMatchObject({ status: 409 });
  expect(await namesIn(ride)).toContain("Rohan");
});

test("TEST-50: if the new ride fills up at that moment, the student keeps the old one and is told why", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 20; round++) {
    const [ride, target] = [await groupOf(["Priya", "Rohan"], aDayLater(round)), await create("Vikram", { ...aDayLater(round, 30), seats: 2 })];
    const { refused } = await race(round, () => switchTo("Rohan", target, ride), () => join("Meera", target));
    const isIn = (await namesIn(target)).includes("Rohan");
    outcomes.add(isIn ? "switched" : "stayed");
    expect((await namesIn(ride)).includes("Rohan")).toBe(!isIn);
    expect(refused).toMatchObject([{ status: 409, message: `This ride just filled up.${isIn ? "" : " You still have your current ride."}` }]);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["stayed", "switched"]);
});

test("TEST-51: two students switch into each other's full rides at the same moment. Both stay, and nothing hangs", async () => {
  for (let round = 0; round < 20; round++) {
    const [one, other] = [await groupOf(["Priya", "Rohan"], { ...aDayLater(round), seats: 2 }), await groupOf(["Vikram", "Meera"], { ...aDayLater(round, 30), seats: 2 })];
    const { refused } = await race(round, () => switchTo("Rohan", other, one), () => switchTo("Meera", one, other));
    expect(refused).toMatchObject(Array(2).fill({ status: 409, message: "This ride just filled up. You still have your current ride." }));
    expect([await namesIn(one), await namesIn(other)]).toEqual([["Priya", "Rohan"], ["Vikram", "Meera"]]);
  }
});

test("with room for both, they change places. If both were alone in their rides, one joins the other", async () => {
  for (let round = 0; round < 20; round++) {
    const isAlone = round % 4 < 2;
    const [one, other] = [await create(isAlone ? "Rohan" : "Priya", aDayLater(round)), await create(isAlone ? "Meera" : "Vikram", aDayLater(round, 30))];
    if (!isAlone) for (const [name, id] of [["Rohan", one], ["Meera", other]] as const) await join(name, id);
    const { done, refused } = await race(round, () => switchTo("Rohan", other, one), () => switchTo("Meera", one, other));
    if (isAlone) {
      // Whoever comes first joins the other one. The second one would have to leave a ride that is theirs together.
      expect([done.length, refused.length]).toEqual([1, 1]);
    } else {
      expect([await namesIn(one), await namesIn(other)]).toEqual([["Priya", "Meera"], ["Vikram", "Rohan"]]);
    }
    await expectNoMixUp();
  }
});

test("TEST-52: a ride between two others is for the same trip as both, and the student leaves both or none", async () => {
  const [first, second, between] = [await groupOf(["Priya", "Rohan"]), await groupOf(["Meera", "Rohan"], aDayLater(1)), await create("Vikram", { minutesLater: 12 * 60 })];
  for (const leaving of [[first], [second], []]) {
    const error = await join("Rohan", between, { leaving: leaving.map((id) => ({ id, seen: justASeat })) }).catch((reason) => reason);
    expect(error.message).toMatch(/^You’ll leave your current ride with Priya Nair .+ You’ll leave your current ride with Meera Iyer .+ Do you still want to switch\?$/);
    expect(error.more.agree.leaving).toHaveLength(2);
  }
  await switchTo("Rohan", between, second, first);
  expect([await namesIn(first), await namesIn(second), await namesIn(between)]).toEqual([["Priya"], ["Meera"], ["Vikram", "Rohan"]]);
});

test("TEST-53: a ride that appears, disappears, or is booked between the question and the answer: the student is asked again", async () => {
  const [ride, asked, target] = [await groupOf(["Priya", "Rohan"]), await createForApproval("Meera", aDayLater(1)), await create("Vikram", { minutesLater: 12 * 60 })];
  // It is the same trip as the target, but not as the ride.
  await approve("Meera", await ask("Rohan", asked));
  await expect(switchTo("Rohan", target, ride)).rejects.toMatchObject({ status: 409, more: { agree: { leaving: expect.arrayContaining([{ id: asked, seen: justASeat }]) } } });
  await leave("Rohan", asked);

  await book("Priya", ride, "booked");
  await expect(switchTo("Rohan", target, ride)).rejects.toMatchObject({ message: expect.stringContaining("Your current ride is already booked. Do you still want to switch?") });
  await cancel("Priya", ride);
  const gone = { message: rideGone, more: { agree: { leaving: [] } } };
  await expect(switchTo("Rohan", target, ride)).rejects.toMatchObject(gone);
  await join("Rohan", target, { leaving: [] });
  expect(await namesIn(target)).toEqual(["Vikram", "Rohan"]);
  await expectNoMixUp();
});

test("TEST-53: the question warns that booking has started, and whoever has read that is not asked again when it is booked", async () => {
  const [ride, target] = [await groupOf(["Priya", "Rohan"]), await create("Vikram", { minutesLater: 30 })];
  await book("Priya", ride, "booking");
  const { message, more } = await switchTo("Rohan", target, ride).catch((reason) => reason);
  expect(message).toContain("Booking for your current ride has already started.");
  await book("Priya", ride, "booked");
  await join("Rohan", target, more.agree);
  expect(await namesIn(target)).toEqual(["Vikram", "Rohan"]);
});

test("TEST-49: an organiser reads who takes over their ride, or that it will be cancelled", async () => {
  const [ride, target] = [await groupOf(["Priya", "Rohan", "Meera"]), await create("Vikram", { minutesLater: 30 })];
  const question = async () => (await join("Priya", target, { leaving: [] }).catch((reason) => reason)).message;
  expect(await question()).toMatch(/^You’ll join this one, and Rohan Mehta will take over your current ride \(/);
  // While she is still booking, there are no details to share yet.
  await book("Priya", ride, "booking");
  expect(await question()).toMatch(/\)\. Booking for your current ride has already started\. Do you still want to switch\?$/);
  await book("Priya", ride, "booked");
  expect(await question()).toMatch(
    /\)\. Your current ride is already booked\. Share the booking details with Rohan Mehta before you switch\. Do you still want to switch\?$/,
  );
  await book("Priya", ride, "not_booked");
  for (const name of ["Rohan", "Meera"]) await leave(name, ride);
  await book("Priya", ride, "booking");
  expect(await question()).toMatch(
    /because nobody else is in it\. If a cab or an auto is already booked, cancel that booking as well\. Do you still want to switch\?$/,
  );
  await book("Priya", ride, "not_booked");
  expect(await question()).toMatch(/^Your current ride .+ will be cancelled, because nobody else is in it\. Do you still want to switch\?$/);
});

test("an organiser who gives up a ride that others have asked for reads who will be told, until the requests run out", async () => {
  const [ride, target] = [await createForApproval("Priya"), await create("Vikram", { minutesLater: 120 })];
  await ask("Rohan", ride);
  const question = async () => (await join("Priya", target, { leaving: [] }).catch((reason) => reason)).message;
  expect(await question()).toMatch(/because nobody else is in it\. Rohan Mehta asked to join and will be notified\. Do you still want to switch\?$/);
  vi.setSystemTime(departsAt.getTime() - hour);
  expect(await question()).toMatch(/because nobody else is in it\. Do you still want to switch\?$/);
});

test("if the old ride goes on, nobody who waits for an answer there is named, and an ordinary member never reads who it is", async () => {
  const [ride, target] = [await createForApproval("Priya"), await create("Vikram", { minutesLater: 30 })];
  await approve("Priya", await ask("Rohan", ride));
  await ask("Meera", ride);
  for (const name of ["Priya", "Rohan"]) {
    const { message } = await join(name, target, { leaving: [] }).catch((reason) => reason);
    expect(message, name).toContain("Do you still want to switch?");
    expect(message, name).not.toContain("Meera");
  }
});

test("switching while the old ride is cancelled, or while the student is removed from it: one ride or a new question, never none", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 24; round++) {
    const [ride, target] = [await groupOf(["Priya", "Rohan"], aDayLater(round)), await create("Vikram", aDayLater(round, 30))];
    const isCancelled = round % 4 < 2;
    const end = isCancelled ? () => cancel("Priya", ride) : () => remove("Priya", ride, "Rohan");
    let result = "";
    const change = () => switchTo("Rohan", target, ride).then(() => void (result = "in"), (reason) => void (result = reason.message));
    await race(round, change, () => end().catch(() => {}));
    expect(["in", rideGone]).toContain(result);
    expect((await namesIn(target)).includes("Rohan")).toBe(result === "in");
    outcomes.add(`${isCancelled ? "cancelled" : "removed"} ${result === "in" ? "too late" : "first"}`);
    await expectNoMixUp();
  }
  expect([...outcomes].sort()).toEqual(["cancelled first", "cancelled too late", "removed first", "removed too late"]);
});

test("one student switches to two rides at the same moment, or presses twice: one ride", async () => {
  for (let round = 0; round < 12; round++) {
    const [ride, first, second] = [await groupOf(["Priya", "Rohan"], aDayLater(round)), await create("Vikram", aDayLater(round, 30)), await create("Meera", aDayLater(round, 60))];
    const { done } = await race(round, () => switchTo("Rohan", first, ride), () => switchTo("Rohan", second, ride));
    expect(done).toHaveLength(1);
    const now = (await namesIn(first)).includes("Rohan") ? first : second;
    const { refused } = await atOnce([() => switchTo("Rohan", now, ride), () => switchTo("Rohan", now, ride)]);
    expect(refused).toEqual([]);
    await expectNoMixUp();
  }
});

test("a ride whose organiser decides cannot be switched to, and neither can one that removed the student", async () => {
  const [ride, asked, open] = [await groupOf(["Priya", "Rohan"]), await createForApproval("Meera"), await create("Vikram")];
  await expect(switchTo("Rohan", asked, ride)).rejects.toMatchObject({ message: "You need to send a request to join this ride." });
  await switchTo("Rohan", open, ride);
  await remove("Vikram", open, "Rohan");
  await join("Rohan", ride);
  await expect(switchTo("Rohan", open, ride)).rejects.toMatchObject({ message: "You were removed from this ride, so you can’t join it again. You still have your current ride." });
});

test("whoever cannot switch reads that they still have their ride only if they do", async () => {
  const [ride, target] = [await groupOf(["Priya", "Rohan"]), await groupOf(["Vikram", "Meera"], { minutesLater: 30, seats: 2 })];
  const full = "This ride just filled up.";
  await expect(switchTo("Rohan", target, ride)).rejects.toMatchObject({ message: `${full} You still have your current ride.` });
  await cancel("Priya", ride);
  await expect(switchTo("Rohan", target, ride)).rejects.toMatchObject({ message: full });
  // Nor do they still have a ride that has left.
  const [first, later] = [await groupOf(["Priya", "Rohan"], aDayLater(1)), await groupOf(["Vikram", "Meera"], aDayLater(1, 30))];
  vi.setSystemTime(departsAt.getTime() + 24 * hour);
  await expect(switchTo("Rohan", later, first)).rejects.toMatchObject({ message: "Too late to join. This ride leaves in less than an hour." });
});

test("what a switch means is worked out again: someone who manages their ride by now is asked again", async () => {
  const [ride, target] = [await groupOf(["Priya", "Rohan", "Meera"]), await create("Vikram", { minutesLater: 30 })];
  await leave("Priya", ride);
  await expect(join("Rohan", target, { leaving: [{ id: ride, seen: justASeat }] })).rejects.toMatchObject({
    message: expect.stringMatching(/^You’ll join this one, and Meera Iyer will take over your current ride \(.+\)\. Do you still want to switch\?$/),
    more: { agree: { leaving: [{ id: ride, seen: { booking: "not_booked", outcome: "handover" } }] } },
  });
  expect(await namesIn(ride)).toEqual(["Rohan", "Meera"]);
});

test("whoever loses their ride while they create their own is asked whether they still want to", async () => {
  const ride = await groupOf(["Priya", "Rohan"]);
  const { more } = await create("Rohan", { minutesLater: 30 }).catch((reason) => reason);
  await remove("Priya", ride, "Rohan");
  const question = { status: 409, message: "You’re not in your other ride any more. Do you still want to create this one?", more: { leaving: [] } };
  await expect(create("Rohan", { minutesLater: 30, ...more })).rejects.toMatchObject(question);
  expect(await namesIn(await create("Rohan", { minutesLater: 30, leaving: [] }))).toEqual(["Rohan"]);
});

test("creating a group with a ride and a request asks about both at once, and gives up both", async () => {
  const [ride, asked] = [await groupOf(["Priya", "Rohan"]), await createForApproval("Meera", aDayLater(1))];
  await ask("Rohan", asked);
  const middle = { minutesLater: 12 * 60 };
  const error = await create("Rohan", middle).catch((reason) => reason);
  expect(error).toMatchObject({ status: 409, more: { yourGroups: [ride], requestsToWithdraw: 1, leaving: [{ id: ride, seen: justASeat }] } });
  expect(error.message).toMatch(
    /^You already have a ride for this trip\. You’ll leave your current ride with Priya Nair .+ and create a new one\. If you create your own ride, your waiting request for this trip will be cancelled\.$/,
  );
  // A yes to only one of the two is not enough.
  await expect(create("Rohan", { ...middle, requestsToWithdraw: 1 })).rejects.toMatchObject({ status: 409 });
  await expect(create("Rohan", { ...middle, leaving: error.more.leaving })).rejects.toMatchObject({ status: 409 });
  expect(await db.$count(groups)).toBe(2);

  const own = await create("Rohan", { ...middle, ...error.more });
  expect([await namesIn(own), await namesIn(ride), await requestsOf("Rohan")]).toEqual([["Rohan"], ["Priya"], ["withdrawn"]]);
  await expectNoMixUp();
});

test("TEST-28: whoever joins or asks while the organiser changes the trip or the fare sees the new details first", async () => {
  const outcomes = new Set<string>();
  for (let round = 0; round < 32; round++) {
    const isOpen = round % 4 < 2;
    const groupId = await create("Priya", { joining: isOpen ? "open" : "approval", ...aDayLater(round) });
    const details = detailsOf(await view("Rohan", groupId));
    const changes = [{ departure: new Date(departsAt.getTime() + (round * 24 * 60 + 90) * minute) }, { fare: 900 }][Math.floor(round / 4) % 2]!;
    const enter = () => (isOpen ? join("Rohan", groupId, { details }) : ask("Rohan", groupId, { details }));
    const { refused } = await race(round, enter, () => change("Priya", groupId, changes));
    const isIn = isOpen ? (await namesIn(groupId)).includes("Rohan") : (await requestsOf("Rohan")).at(-1) === "waiting" && (await view("Rohan", groupId)).yourRequest?.state === "waiting";
    outcomes.add(`${"fare" in changes ? "fare" : "trip"} ${isIn ? "student first" : "change first"}`);
    if (!isIn) {
      const now = detailsOf(await view("Rohan", groupId));
      expect(refused).toMatchObject([{ status: 409, message: expect.stringMatching(/^This ride has just changed\./), more: { agree: { details: now } } }]);
      // Having seen them, the student gets in.
      await (isOpen ? join("Rohan", groupId, { details: now }) : ask("Rohan", groupId, { details: now }));
    } else if (!("fare" in changes)) {
      expect(refused).toMatchObject([{ more: { isLocked: true } }]);
    }
    await expectNoMixUp();
  }
  expect(outcomes.size).toBeGreaterThanOrEqual(3);
});

test("what counts as changed: the seats and the organiser as well, but not that someone else has joined", async () => {
  const groupId = await groupOf(["Priya", "Meera"]);
  const details = async () => detailsOf(await view("Rohan", groupId));
  const before = await details();
  await join("Arjun", groupId);
  expect(await details()).toBe(before);
  await change("Priya", groupId, { seats: 5 });
  expect(await details()).not.toBe(before);
  const beforeHandover = await details();
  await leave("Priya", groupId);
  // Read first. Otherwise the refusal can arrive while nobody is waiting for it yet, and the whole run fails.
  const now = await details();
  await expect(join("Rohan", groupId, { details: beforeHandover })).rejects.toMatchObject({ more: { agree: { details: now } } });
});

test("through the API: joining with old details, switching, and starting a group", async () => {
  const [ride, target] = [await groupOf(["Priya", "Rohan"]), await create("Vikram", { minutesLater: 30 })];
  const headers = await signedIn("Rohan");
  const send = (route: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>, id: string, body: unknown) =>
    route(request(`/api/groups/${id}/x`, { method: "POST", body: JSON.stringify(body), headers }), { params: Promise.resolve({ id }) });
  const leaving = [{ id: ride, seen: justASeat }];
  for (const wrong of [{ details: 5 }, { leaving: "all" }, { leaving: [{ id: ride }] }, { leaving: Array(21).fill(leaving[0]) }]) {
    for (const route of [joinRoute, askRoute]) expect((await send(route, target, wrong)).status).toBe(400);
  }
  const outdated = await send(joinRoute, target, { details: "something else", leaving });
  const { agree } = await outdated.json();
  expect([outdated.status, agree.details]).toEqual([409, detailsOf(await view("Rohan", target))]);
  expect((await send(joinRoute, target, { ...agree, leaving })).status).toBe(200);

  const { departsAt: at, ...trip } = sampleTrip();
  const start = (more: object) => createRoute(request("/api/groups", { method: "POST", body: JSON.stringify({ ...trip, departure: toIndianTime(at), seats: 3, ...more }), headers }));
  const question = await (await start({})).json();
  expect(question.leaving).toEqual([{ id: target, seen: justASeat }]);
  expect((await start({ leaving: question.leaving })).status).toBe(201);
  expect(await namesIn(target)).toEqual(["Vikram"]);
});
