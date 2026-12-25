import { afterAll, expect, test } from "vitest";
import { db } from "@/server/db";
import { accounts, attempts, demoMark, sessions, users } from "@/server/db/schema";
import { demoAccounts } from "../../scripts/demo-accounts";
import { markAsDemo, resetDemoData } from "../../scripts/demo-data";
import { person } from "../steps/people";
import { sendSignIn } from "./requests";

// Whatever a test here does, the next file starts with a marked and fresh database.
afterAll(async () => {
  await db.insert(demoMark).values({}).onConflictDoNothing();
  await resetDemoData();
});

const people = () =>
  db
    .select({ id: users.id, name: users.name, email: users.email, phone: users.phone, role: users.role })
    .from(users)
    .orderBy(users.id);

test("TEST-5: no phone number in the demo can be a real Indian mobile number", async () => {
  const phones = (await people()).map(({ phone }) => phone);
  expect(phones).toHaveLength(demoAccounts.length);
  for (const phone of phones) expect(phone).toMatch(/^0\d{9}$/);
  expect(new Set(phones).size).toBe(phones.length);
});

test("there are a few students and exactly one administrator, and all of them can sign in", async () => {
  const roles = (await people()).map(({ role }) => role);
  expect(roles.filter((role) => role === "admin")).toHaveLength(1);
  expect(roles.filter((role) => role === "student").length).toBeGreaterThanOrEqual(3);

  for (const { name } of demoAccounts) {
    expect((await sendSignIn(person(name.split(" ")[0]!))).status, name).toBe(200);
  }
});

test("students cannot sign in as the administrator with their own password", async () => {
  const response = await sendSignIn({ email: person("Latha").email, password: person("Priya").password });
  expect(response.status).toBe(401);
});

test("TEST-7: two resets give the same data, remove everything else, and keep the mark", async () => {
  await resetDemoData();
  const first = await people();
  const [mark] = await db.select().from(demoMark);

  // Traces of people using the demo.
  await sendSignIn(person("Priya"));
  await db.update(users).set({ name: "Changed" });
  await db.insert(users).values({ id: "extra", name: "Extra", email: "extra@campusride.example" });

  await resetDemoData();
  expect(await people()).toEqual(first);
  expect(await db.$count(accounts)).toBe(first.length);
  expect(await db.$count(sessions)).toBe(0);
  expect(await db.$count(attempts)).toBe(0);
  expect(await db.select().from(demoMark)).toEqual([mark]);
});

test("TEST-7: without the demo mark, the safety check stops the reset, and nothing changes", async () => {
  await db.update(users).set({ name: "A real person" });
  await db.delete(demoMark);
  const before = await db.select().from(users).orderBy(users.id);

  await expect(resetDemoData()).rejects.toThrow("not marked as a demo");
  expect(await db.select().from(users).orderBy(users.id)).toEqual(before);
  expect(await db.$count(accounts)).toBe(before.length);

  // Nor can a database with people in it be marked by mistake.
  await expect(markAsDemo()).rejects.toThrow("already has accounts");
  expect(await db.$count(demoMark)).toBe(0);
});

test("the mark can be set once, on an empty database, and setting it again changes nothing", async () => {
  await db.delete(users);
  await db.delete(demoMark);
  await markAsDemo();
  const marked = await db.select().from(demoMark);
  expect(marked).toHaveLength(1);

  await markAsDemo();
  expect(await db.select().from(demoMark)).toEqual(marked);
  await expect(db.insert(demoMark).values({ onlyRow: false })).rejects.toThrow();
});
