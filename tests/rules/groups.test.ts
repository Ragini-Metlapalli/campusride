import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as joinRoute } from "@/app/api/groups/[id]/join/route";
import { POST as createRoute } from "@/app/api/groups/route";
import { env } from "@/env";
import { serverProblem, signedOut } from "@/messages";
import { hour, minute, toIndianTime } from "@/rules/time";
import { isSameJourney } from "@/rules/trips";
import { db } from "@/server/db";
import { groups, memberships } from "@/server/db/schema";
import { createGroup, joinGroup } from "@/server/groups";
import { changeMembers, membership } from "@/server/memberships";
import { demoAccounts } from "../../scripts/demo-accounts";
import { person } from "../steps/people";
import { cookieFrom, request, sendSignIn } from "./requests";
import { airport, moved, sampleTrip } from "./sample-trips";

const morning = new Date(sampleTrip().departsAt.getTime() - 12 * hour);

// Only the clock of the app stands still. The database and the network go on as usual.
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: morning });
  await db.delete(memberships);
  await db.delete(groups);
});
afterEach(() => void vi.useRealTimers());

type Changes = Parameters<typeof sampleTrip>[0] & { seats?: number; fare?: number };
/** The group counts as an older one, so that a test with many rounds does not run into the limit for one day. */
async function create(organiser: string, { seats = 4, fare, ...trip }: Changes = {}) {
  const id = await createGroup(person(organiser).id, { ...sampleTrip(trip), seats, fare });
  await db.update(groups).set({ createdAt: sql`now() - interval '2 days'` }).where(eq(groups.id, id));
  return id;
}
const join = (name: string, groupId: string) => joinGroup(person(name).id, groupId);
const membersOf = async (groupId: string) =>
  (await db.select().from(memberships).where(eq(memberships.groupId, groupId)).orderBy(memberships.id)).map(({ userId }) => userId);

const clash = (...yourGroups: string[]) => ({
  status: 409,
  message: "You already have a ride for this trip.",
  more: { yourGroups },
});
const full = { status: 409, message: "This group just filled up." };

/** Starts all actions at once, and tells apart what worked and what was refused. */
async function atOnce(actions: (() => Promise<unknown>)[]) {
  const results = await Promise.allSettled(actions.map((action) => action()));
  return {
    done: results.filter(({ status }) => status === "fulfilled"),
    refused: results.flatMap((result) => (result.status === "rejected" ? [result.reason] : [])),
  };
}

test("TEST-24: the organiser has a seat from the start, and whoever joins gets the next one", async () => {
  const id = await create("Priya");
  expect(await membersOf(id)).toEqual([person("Priya").id]);
  await join("Rohan", id);
  await join("Ananya", id);
  expect(await membersOf(id)).toEqual([person("Priya").id, person("Rohan").id, person("Ananya").id]);
});

test("TEST-25: once the last seat is taken, nobody else gets in", async () => {
  const id = await create("Priya", { seats: 2 });
  await join("Rohan", id);
  await expect(join("Ananya", id)).rejects.toMatchObject(full);
  expect(await membersOf(id)).toHaveLength(2);
});

test("TEST-26: ten students join the last seat at the same moment, and exactly one gets it", async () => {
  const students = demoAccounts.filter(({ role, id }) => role === "student" && id !== person("Priya").id);
  expect(students).toHaveLength(10);

  // Many rounds, each a day later, because a mistake in the timing would not show every time.
  for (let round = 0; round < 12; round++) {
    const id = await create("Priya", { seats: 2, minutesLater: round * 24 * 60 });
    const { done, refused } = await atOnce(students.map((student) => () => joinGroup(student.id, id)));
    expect(done).toHaveLength(1);
    expect(refused).toHaveLength(9);
    for (const reason of refused) expect(reason).toMatchObject(full);
    expect(await membersOf(id)).toHaveLength(2);
  }
});

test("TEST-27: pressing Join twice quickly gives one seat, and both answers say that it worked", async () => {
  for (let round = 0; round < 10; round++) {
    const id = await create("Priya", { minutesLater: round * 24 * 60 });
    const { refused } = await atOnce([() => join("Rohan", id), () => join("Rohan", id)]);
    expect(refused).toEqual([]);
    expect(await membersOf(id)).toEqual([person("Priya").id, person("Rohan").id]);
  }
});

test("TEST-40: a student who joins two groups for one journey at the same moment gets one of them", async () => {
  for (let round = 0; round < 10; round++) {
    const day = round * 24 * 60;
    const [first, second] = [await create("Priya", { minutesLater: day }), await create("Ananya", { minutesLater: day + 45 })];
    const { done, refused } = await atOnce([() => join("Rohan", first), () => join("Rohan", second)]);
    expect(done).toHaveLength(1);

    const joined = (await membersOf(first)).includes(person("Rohan").id) ? [first, second] : [second, first];
    expect(await membersOf(joined[0]!)).toHaveLength(2);
    expect(await membersOf(joined[1]!)).toHaveLength(1);
    expect(refused).toMatchObject([clash(joined[0]!)]);
  }
});

test("TEST-40: creating and joining at the same moment also gives one group, and the other one is not saved", async () => {
  const id = await create("Priya");
  const { done, refused } = await atOnce([() => create("Rohan"), () => join("Rohan", id), () => create("Rohan")]);
  expect(done).toHaveLength(1);
  expect(refused).toHaveLength(2);

  const seats = await db.select().from(memberships).where(eq(memberships.userId, person("Rohan").id));
  expect(seats).toHaveLength(1);
  for (const reason of refused) expect(reason).toMatchObject(clash(seats[0]!.groupId));
  expect(await db.$count(groups)).toBe(seats[0]!.groupId === id ? 1 : 2);
});

test("TEST-38: groups 3.8 km and 15 hours apart are the same journey, also hundreds of km from campus", async () => {
  for (const place of [airport, { name: "Chennai Central", latitude: 13.0824, longitude: 80.2752 }]) {
    const [one, other] = [
      await create("Priya", { place }),
      await create("Ananya", { place: moved(place, { east: 3.8 }), minutesLater: 15 * 60 }),
    ];
    await join("Rohan", one);
    await expect(join("Rohan", other)).rejects.toMatchObject(clash(one));
    await db.delete(memberships);
  }
});

test("TEST-39: a group 4.2 km away and one 16 hours and 10 minutes later are other journeys", async () => {
  await join("Rohan", await create("Priya"));
  await join("Rohan", await create("Ananya", { place: moved(airport, { north: 4.2 }) }));
  await join("Rohan", await create("Meera", { minutesLater: 16 * 60 + 10 }));
  expect(await db.$count(memberships, eq(memberships.userId, person("Rohan").id))).toBe(3);
});

test("a group between two others that a student is in clashes with both, and both are named", async () => {
  const [first, second] = [await create("Rohan"), await create("Rohan", { minutesLater: 24 * 60 })];
  await expect(create("Rohan", { minutesLater: 12 * 60 })).rejects.toMatchObject(clash(first, second));
});

test("TEST-98: one student can start ten groups in a day, also when many requests arrive at the same moment", async () => {
  const start = (name: string, day: number) => createGroup(person(name).id, { ...sampleTrip({ minutesLater: day * 24 * 60 }), seats: 4 });
  const { done, refused } = await atOnce(Array.from({ length: 14 }, (_, day) => () => start("Rohan", day)));
  expect(done).toHaveLength(10);
  expect(refused).toHaveLength(4);
  const limit = { status: 429, message: "You’ve started 10 groups in one day, and that’s the most. Join one, or try again tomorrow." };
  for (const reason of refused) expect(reason).toMatchObject(limit);
  expect(await db.$count(groups)).toBe(10);

  // It does not affect anybody else, nor joining.
  await join("Rohan", await start("Priya", 20));
  await expect(start("Rohan", 21)).rejects.toMatchObject(limit);
  await db.update(groups).set({ createdAt: sql`now() - interval '24 hours 1 second'` });
  expect(await start("Rohan", 22)).toBeTruthy();
});

test("TEST-66: from its closing time on, nobody can join a group", async () => {
  const id = await create("Priya");
  vi.setSystemTime(sampleTrip().departsAt.getTime() - hour - 1);
  await join("Rohan", id);
  vi.setSystemTime(sampleTrip().departsAt.getTime() - hour);
  await expect(join("Ananya", id)).rejects.toMatchObject({ status: 409, message: "This group just closed." });
  vi.setSystemTime(sampleTrip().departsAt);
  await expect(join("Ananya", id)).rejects.toMatchObject({ status: 409, message: "This cab just left." });
  expect(await membersOf(id)).toHaveLength(2);
});

test("TEST-67: a student whose group has departed joins a later one, and stays a member of the first", async () => {
  const [missed, later] = [await create("Priya", { fare: 900 }), await create("Ananya", { minutesLater: 90 })];
  await join("Rohan", missed);
  await expect(join("Rohan", later)).rejects.toMatchObject(clash(missed));

  vi.setSystemTime(sampleTrip().departsAt);
  await join("Rohan", later);
  expect(await membersOf(later)).toContain(person("Rohan").id);
  expect(await membersOf(missed)).toEqual([person("Priya").id, person("Rohan").id]);
  // The others in the departed group are not touched.
  const finished = await db.select().from(memberships).where(eq(memberships.finished, true));
  expect(finished).toMatchObject([{ groupId: missed, userId: person("Rohan").id }]);
});

test("TEST-67: an organiser whose group has departed can start a later one", async () => {
  const missed = await create("Priya");
  await expect(create("Priya", { minutesLater: 90 })).rejects.toMatchObject(clash(missed));
  vi.setSystemTime(sampleTrip().departsAt);
  expect(await membersOf(await create("Priya", { minutesLater: 90 }))).toEqual([person("Priya").id]);
});

test("a group that does not exist cannot be joined, whatever is in the address", async () => {
  for (const id of ["no-such-group", "", "a\u0000b", "🚕", "x".repeat(5000)]) {
    await expect(join("Rohan", id), id.slice(0, 20)).rejects.toMatchObject({ status: 404 });
  }
});

/** Saves a seat without any of our checks, as a mistake in the code could. */
async function saveDirectly(name: string, group: Parameters<typeof membership>[1]) {
  const error = await db.insert(memberships).values(membership(person(name).id, group)).then(
    () => undefined,
    (reason) => reason.cause,
  );
  return error && `${error.code} ${error.constraint}`;
}

test("TEST-48: the database itself refuses a second seat for one journey, on either side of midnight", async () => {
  const nextDay = { minutesLater: 45 };
  const [first, second] = [await create("Priya"), await create("Ananya", nextDay)];
  expect(await saveDirectly("Rohan", { ...sampleTrip(), id: first })).toBeUndefined();
  expect(await saveDirectly("Rohan", { ...sampleTrip(nextDay), id: second })).toBe("23P01 one_group_per_journey");
  expect(await saveDirectly("Rohan", { ...sampleTrip(), id: first })).toMatch(/^(23P01 one_group_per_journey|23505 one_membership_per_group)$/);
});

test("the database itself refuses more members than seats, and fewer seats than members", async () => {
  const id = await create("Priya", { seats: 2 });
  await join("Rohan", id);
  expect(await saveDirectly("Ananya", { ...sampleTrip(), id })).toBe("23514 no_more_members_than_seats");
  await expect(db.update(groups).set({ seats: 1 })).rejects.toMatchObject({ cause: { constraint: "no_more_members_than_seats" } });
  await db.update(groups).set({ seats: 3 });
  expect(await saveDirectly("Ananya", { ...sampleTrip(), id })).toBeUndefined();
});

test("the database itself gives the last seat to only one of two who take it at the same moment", async () => {
  const id = await create("Priya", { seats: 2 });
  const take = (name: string) =>
    db.transaction(async (tx) => {
      await tx.insert(memberships).values(membership(person(name).id, { ...sampleTrip(), id }));
      // Nothing is saved yet, so neither of them could see the seat of the other.
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
  const { done, refused } = await atOnce([() => take("Rohan"), () => take("Ananya")]);
  expect(done).toHaveLength(1);
  expect(refused).toMatchObject([{ cause: { constraint: "no_more_members_than_seats" } }]);
});

test("DEC-19: the app and the database always agree on what the same journey is", async () => {
  const pairs = Array.from({ length: 6_000 }, () => {
    const place = { name: "", latitude: 8 + Math.random() * 26, longitude: 69 + Math.random() * 27 };
    // Most pairs lie within a metre and a minute of the limits, where a difference would show.
    const km = Math.random() < 0.7 ? 4 + (Math.random() - 0.5) * 0.002 : Math.random() * 6;
    const minutes = Math.random() < 0.5 ? 16 * 60 + Math.floor(Math.random() * 3) - 1 : Math.floor(Math.random() * 1200);
    const angle = Math.random() * 2 * Math.PI;
    const other = { place: moved(place, { north: km * Math.sin(angle), east: km * Math.cos(angle) }), minutesLater: minutes };
    return [sampleTrip({ place }), sampleTrip({ ...other, direction: Math.random() < 0.9 ? "from_campus" : "to_campus" })] as const;
  });
  const row = (trip: ReturnType<typeof sampleTrip>) => membership("", { ...trip, id: "" });
  let same = 0;
  for (let start = 0; start < pairs.length; start += 1_000) {
    const part = pairs.slice(start, start + 1_000);
    const { rows } = await db.execute<{ same: boolean }>(
      sql.join(
        part.map(([a, b], index) => {
          const [first, second] = [row(a), row(b)];
          return sql`select ${index}::int as n, ${first.direction}::text = ${second.direction}::text and ${first.area} && ${second.area} and ${first.period} && ${second.period} as same`;
        }),
        sql` union all `,
      ).append(sql` order by n`),
    );
    expect(rows.map((each) => each.same)).toEqual(part.map(([a, b]) => isSameJourney(a, b)));
    same += rows.filter((each) => each.same).length;
  }
  // Both answers have to occur often, or this test would prove nothing.
  expect(same).toBeGreaterThan(600);
  expect(same).toBeLessThan(5_400);
});

test("when the database stops an action because of a deadlock, it is tried once more", async () => {
  const failWith = (code: string) => sql.raw(`do $$ begin raise exception 'stopped' using errcode = '${code}'; end $$`);
  let attempts = 0;
  const result = await changeMembers(async (tx) => {
    if (++attempts === 1) await tx.execute(failWith("40P01"));
    return "done";
  });
  expect([result, attempts]).toEqual(["done", 2]);

  attempts = 0;
  const alwaysFails = (code: string) => changeMembers((tx) => (attempts++, tx.execute(failWith(code))));
  await expect(alwaysFails("40P01")).rejects.toMatchObject({ cause: { code: "40P01" } });
  expect(attempts).toBe(2);
  await expect(alwaysFails("23514")).rejects.toMatchObject({ cause: { code: "23514" } });
  expect(attempts).toBe(3);
});

const signedIn = async (name: string) => ({ cookie: cookieFrom(await sendSignIn(person(name))) });
const send = (body: unknown, headers = {}) =>
  createRoute(request("/api/groups", { method: "POST", body: JSON.stringify(body), headers }));
const sendJoin = (id: string, headers = {}) =>
  joinRoute(request(`/api/groups/${id}/join`, { method: "POST", headers }), { params: Promise.resolve({ id }) });

/** What the form sends. */
function form({ departsAt, ...trip }: ReturnType<typeof sampleTrip>, more = {}) {
  return { ...trip, departure: toIndianTime(departsAt), seats: 4, ...more };
}

test("TEST-37: through the API, a member can neither join nor create another group for the journey", async () => {
  const headers = await signedIn("Rohan");
  const created = await send(form(sampleTrip()), headers);
  expect(created.status).toBe(201);
  const { id } = await created.json();
  const other = await create("Priya", { minutesLater: 30 });

  for (const response of [await sendJoin(other, headers), await send(form(sampleTrip({ minutesLater: 60 })), headers)]) {
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ message: "You already have a ride for this trip.", yourGroups: [id] });
  }
  expect(await db.$count(groups)).toBe(2);
  expect(await db.$count(memberships)).toBe(2);
});

test("TEST-14 and TEST-82: the API refuses wrong input with a message for each field, and saves nothing", async () => {
  const headers = await signedIn("Rohan");
  const soon = { departsAt: new Date(Date.now() + 30 * minute) };
  const wrong = [
    [form(sampleTrip(soon)), "departure"],
    [form(sampleTrip(), { place: undefined }), "place"],
    [form(sampleTrip(), { seats: 7 }), "seats"],
    [form(sampleTrip(), { seats: "4" }), "seats"],
    [form(sampleTrip(), { fare: 0 }), "fare"],
    [form(sampleTrip({ place: { ...airport, name: "a".repeat(101) } })), "place"],
  ] as const;
  for (const [body, field] of wrong) {
    const response = await send(body, headers);
    expect(response.status, field).toBe(400);
    expect(await response.json()).toEqual({ message: expect.any(String), problems: { [field]: expect.any(String) } });
  }
  expect((await send("not a form", headers)).status).toBe(400);
  expect(await db.$count(groups)).toBe(0);
});

test("TEST-3: signed out, nobody can create or join a group", async () => {
  const id = await create("Priya");
  for (const response of [await send(form(sampleTrip())), await sendJoin(id)]) {
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ message: signedOut });
  }
  expect(await db.$count(memberships)).toBe(1);
});

test("another website cannot create or join a group for someone who is signed in here", async () => {
  const id = await create("Priya");
  const cookie = await signedIn("Rohan");
  for (const origin of ["https://evil.example", `${env.BETTER_AUTH_URL}.evil.example`, "null"]) {
    const headers = { ...cookie, origin };
    for (const response of [await send(form(sampleTrip({ minutesLater: 48 * 60 })), headers), await sendJoin(id, headers)]) {
      expect(response.status, origin).toBe(403);
    }
  }
  expect(await db.$count(memberships)).toBe(1);
});

test("when a connection to the database is lost in the middle of an action, only that action fails", async () => {
  const action = changeMembers(async (tx) => {
    const { rows } = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
    await db.execute(sql`select pg_terminate_backend(${rows[0]!.pid})`);
    // The bad news arrives while no query is waiting for an answer. Without a listener, that would stop the server.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await tx.delete(groups);
  });
  await expect(action).rejects.toThrow();
  expect(await create("Priya")).toBeTruthy();
});

test("when the database fails, nothing is half saved, and the log holds no names or places", async () => {
  const headers = await signedIn("Rohan");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await db.execute(sql`alter table memberships rename to hidden_memberships`);
  try {
    const response = await send(form(sampleTrip()), headers);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: serverProblem });
  } finally {
    await db.execute(sql`alter table hidden_memberships rename to memberships`);
  }
  expect(await db.$count(groups)).toBe(0);
  const logged = log.mock.calls.flat().map(String).join();
  expect(logged).toContain("does not exist");
  expect(logged).not.toMatch(/Kempegowda|Rohan/);
  log.mockRestore();
});
