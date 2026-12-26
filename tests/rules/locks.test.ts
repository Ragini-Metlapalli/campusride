import { eq, sql } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { noSeatForNow } from "@/messages";
import { db, type Transaction } from "@/server/db";
import { groups, memberships, requests, users } from "@/server/db/schema";
import { lockGroup, lockStudent, membership } from "@/server/memberships";
import { Refusal } from "@/server/refusal";
import { demoAccounts } from "../../scripts/demo-accounts";
import { person } from "../steps/people";
import {
  approve,
  cancel,
  change,
  ask,
  book,
  atOnce,
  create,
  createForApproval,
  expectNoMixUp,
  full,
  join,
  leave,
  membersOf,
  noLongerActive,
  reject,
  remove,
  requestsOf,
  startEachTestInTheMorning,
  switchTo,
  untilSomeoneWaits,
  view,
  withdraw,
} from "./actions";
import { sampleTrip } from "./sample-trips";

/*
 * The tests with simultaneous actions show that nothing goes wrong. These show why: every action locks
 * what the table in DEC-18 says, in the same order.
 */
startEachTestInTheMorning();

const rohan = person("Rohan").id;

type Step = (tx: Transaction) => Promise<unknown>;

/** Runs an action while someone else holds a lock. "meanwhile" happens while the action waits for it. */
async function whileHeld(lock: Step, action: () => Promise<unknown>, meanwhile?: Step) {
  let result: Promise<unknown> = Promise.resolve();
  await db.transaction(async (tx) => {
    await lock(tx);
    result = action();
    // It is looked at only below. Until then, a refusal is not a mistake.
    result.catch(() => {});
    await untilSomeoneWaits();
    await meanwhile?.(tx);
  });
  return result;
}

/** Lets whoever is the organiser at this moment do something with a group. */
async function byOrganiser(id: string, act: (organiser: string, id: string) => Promise<unknown>) {
  const [organiser] = await db.select({ name: users.name }).from(users).innerJoin(groups, eq(groups.organiserId, users.id)).where(eq(groups.id, id));
  return act(organiser!.name.split(" ")[0]!, id);
}

/** Switches the way the page does: with the rides that the student has at this moment. */
async function switchToWhatever(name: string, id: string) {
  const { yourGroups } = await view(name, id);
  return switchTo(name, id, ...yourGroups.map((ride) => ride.id));
}

/** Whether nobody holds a lock right now. */
async function isFree(lock: Step) {
  const attempt = db.transaction(async (tx) => {
    await tx.execute(sql`set local lock_timeout = '10ms'`);
    await lock(tx);
  });
  return attempt.then(() => true, () => false);
}

/** Prepares each action of Rohan, or about him. */
const actions = {
  join: async () => {
    const id = await create("Priya");
    return { id, act: () => join("Rohan", id) };
  },
  ask: async () => {
    const id = await createForApproval("Priya");
    return { id, act: () => ask("Rohan", id) };
  },
  withdraw: async () => {
    const id = await createForApproval("Priya");
    await ask("Rohan", id);
    return { id, act: () => withdraw("Rohan", id) };
  },
  approve: async () => {
    const id = await createForApproval("Priya");
    const request = await ask("Rohan", id);
    return { id, act: () => approve("Priya", request) };
  },
  leave: async () => {
    const id = await create("Priya");
    await join("Rohan", id);
    return { id, act: () => leave("Rohan", id) };
  },
  remove: async () => {
    const id = await create("Priya");
    await join("Rohan", id);
    return { id, act: () => remove("Priya", id, "Rohan") };
  },
  change: async () => {
    const id = await create("Rohan");
    return { id, act: () => change("Rohan", id, { seats: 3 }) };
  },
  reject: async () => {
    const id = await createForApproval("Priya");
    const request = await ask("Rohan", id);
    return { id, act: () => reject("Priya", request) };
  },
};

test.each(Object.entries(actions))("DEC-18: to %s, the student is locked first", async (_, prepare) => {
  const { id, act } = await prepare();
  await whileHeld((tx) => lockStudent(tx, rohan), act, async () => {
    expect(await isFree((tx) => lockGroup(tx, id)), "the group").toBe(true);
  });
});

test.each(Object.entries(actions))("DEC-18: to %s, the group is locked after the student", async (_, prepare) => {
  const { id, act } = await prepare();
  await whileHeld((tx) => lockGroup(tx, id), act, async () => {
    expect(await isFree((tx) => lockStudent(tx, rohan)), "the student").toBe(false);
  });
});

test("DEC-18: to switch, the rides are locked in the same order, whichever way round they are named", async () => {
  const [first, second] = [await create("Priya"), await create("Vikram", { minutesLater: 30 })].sort() as [string, string];
  await join("Rohan", first);
  for (const [from, to] of [[first, second], [second, first]] as const) {
    await whileHeld((tx) => lockGroup(tx, first), () => switchTo("Rohan", to, from), async () => {
      expect(await isFree((tx) => lockGroup(tx, second)), "the second one").toBe(true);
    });
    expect(await membersOf(to)).toContain(rohan);
  }
});

test("DEC-18: to create a group, the student is locked", async () => {
  await whileHeld((tx) => lockStudent(tx, rohan), () => create("Rohan"));
});

test.each([["approve", approve], ["reject", reject]] as const)("DEC-18: to %s, the request is read again after waiting", async (_, answer) => {
  const id = await createForApproval("Priya");
  const request = await ask("Rohan", id);
  const answering = whileHeld((tx) => lockStudent(tx, rohan), () => answer("Priya", request), async (tx) => {
    await tx.update(requests).set({ status: "withdrawn" }).where(eq(requests.id, Number(request)));
  });
  await expect(answering).rejects.toMatchObject(noLongerActive);
  expect(await requestsOf("Rohan")).toEqual(["withdrawn"]);
  expect(await membersOf(id)).toHaveLength(1);
});

test.each([
  ["join", create, async (id: string) => () => join("Rohan", id), full],
  ["ask", createForApproval, async (id: string) => () => ask("Rohan", id), full],
  [
    "approve",
    createForApproval,
    async (id: string) => ask("Rohan", id).then((request) => () => approve("Priya", request)),
    { status: 409, message: noSeatForNow },
  ],
] as const)("DEC-18: to %s, the seats are counted again after waiting", async (_, start, prepare, refusal) => {
  const id = await start("Priya", { seats: 2 });
  const act = await prepare(id);
  // Meera gets the last seat while this action waits.
  const acting = whileHeld((tx) => lockGroup(tx, id), act, async (tx) => {
    await tx.insert(memberships).values(membership(person("Meera").id, { ...sampleTrip(), id }));
  });
  await expect(acting).rejects.toMatchObject(refusal);
  expect(await membersOf(id)).toEqual([person("Priya").id, person("Meera").id]);
});

test.each([
  ["leave", (id: string) => leave("Rohan", id)],
  ["start booking", (id: string) => book("Priya", id, "booking")],
] as const)("DEC-18: to %s, the clock is read only after waiting", async (_, act) => {
  const id = await create("Priya");
  await join("Rohan", id);
  const acting = whileHeld((tx) => lockGroup(tx, id), () => act(id), async () => void vi.setSystemTime(sampleTrip().departsAt));
  await expect(acting).rejects.toMatchObject({ status: 409, message: "This ride has already left." });
});

test("DEC-18: an action does not wait for the people it tells, so two actions cannot end up waiting for each other", async () => {
  const id = await createForApproval("Priya");
  await approve("Priya", await ask("Meera", id));
  const request = await ask("Rohan", id);
  await db.transaction(async (tx) => {
    // Meera and Priya are busy with something else.
    await lockStudent(tx, person("Meera").id);
    await lockStudent(tx, person("Priya").id);
    await approve("Priya", request);
    await ask("Ananya", id);
  });
  expect(await membersOf(id)).toHaveLength(3);
});

test("DEC-18: whatever ten students do at the same moment, nothing gets mixed up, and nobody sees an error", async () => {
  const names = demoAccounts.filter(({ role }) => role === "student").map(({ name }) => name.split(" ")[0]!);
  const any = <Item>(list: readonly Item[]) => list[Math.floor(Math.random() * list.length)]!;
  let worked = 0;

  for (let round = 0; round < 6; round++) {
    // Every group is for the same journey as the next one, but the first and the last are different journeys.
    const at = (hours: number) => ({ minutesLater: (round * 72 + hours) * 60 });
    const ids: string[] = [];
    for (const [index, name] of names.slice(round % 5).slice(0, 5).entries()) {
      ids.push(await create(name, { ...at(index * 6), seats: 2 + (index % 3), joining: index % 3 ? "approval" : "open" }));
    }
    for (let wave = 0; wave < 3; wave++) {
      const waiting = await db
        .select({ request: requests.id, organiser: users.name })
        .from(requests)
        .innerJoin(groups, eq(groups.id, requests.groupId))
        .innerJoin(users, eq(users.id, groups.organiserId))
        .where(eq(requests.status, "waiting"));
      const answers = waiting.flatMap(({ request, organiser }) =>
        [approve, reject].map((answer) => () => answer(organiser.split(" ")[0]!, String(request))),
      );
      const everything = [
        () => join(any(names), any(ids)),
        () => ask(any(names), any(ids)),
        () => ask(any(names), any(ids)),
        () => withdraw(any(names), any(ids)),
        () => leave(any(names), any(ids)),
        () => leave(any(names), any(ids)),
        ...ids.flatMap((id) => [
          () => byOrganiser(id, (organiser) => remove(organiser, id, any(names))),
          () => byOrganiser(id, (organiser) => change(organiser, id, { seats: any([2, 3, 4]), fare: any([null, 900]) })),
          () => byOrganiser(id, (organiser) => change(organiser, id, { departure: sampleTrip(at(any([0, 6, 12, 18, 24]))).departsAt })),
        ]),
        () => byOrganiser(any(ids), (organiser, id) => cancel(organiser, id)),
        ...ids.map((id) => () => switchToWhatever(any(names), id)),
        () => byOrganiser(any(ids), (organiser, id) => book(organiser, id, any(["not_booked", "booking", "booked"]))),
        () => byOrganiser(any(ids), (organiser, id) => book(organiser, id, "not_booked")),
        () => create(any(names), { ...at(any([0, 8, 16, 24])), requestsToWithdraw: any([0, 5]) }),
        () => any(answers)?.(),
        () => any(answers)?.(),
      ];
      const { done, refused } = await atOnce(Array.from({ length: 24 }, () => async () => any(everything)()));
      worked += done.length;
      for (const reason of refused) expect(reason).toBeInstanceOf(Refusal);
      await expectNoMixUp();
    }
  }
  // If nearly everything was refused, this would prove nothing.
  expect(worked).toBeGreaterThan(50);
});
