import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, is, lte, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { readDemoPasswords } from "@/env";
import { db, type Database, type Transaction } from "@/server/db";
import * as schema from "@/server/db/schema";
import { addGroup } from "@/server/groups";
import { confirmStudent } from "@/server/memberships";
import { addRequest } from "@/server/requests";
import { demoAccounts, demoId } from "./demo-accounts";
import { demoGroups } from "./demo-groups";

/** Marks this database as one that contains only made-up data. Needed once, before the first reset. */
export async function markAsDemo() {
  await db.transaction(async (tx) => {
    if (await isMarkedAsDemo(tx)) return;

    // Safety check: a database that already has accounts may hold real data, so it must not get the
    // mark that lets the reset empty it.
    if ((await tx.$count(schema.users)) > 0) {
      throw new Error("This database already has accounts in it, so it cannot become a demo database.");
    }
    await tx.insert(schema.demoMark).values({});
  });
}

/** Empties the database and fills it with the start state of the demo. Only the mark stays. */
export async function resetDemoData(now = new Date()) {
  const passwords = readDemoPasswords();
  const credentials = await Promise.all(
    demoAccounts.map(async ({ id, role }) => ({
      id: `${id}-password`,
      userId: id,
      accountId: id,
      providerId: "credential",
      password: await hashPassword(passwords[role]),
    })),
  );

  // In one transaction, so that a reset that fails halfway changes nothing.
  await db.transaction(async (tx) => {
    if (!(await isMarkedAsDemo(tx))) {
      throw new Error(
        'This database is not marked as a demo, so nothing was changed. If it really holds only made-up data, run "npm run demo:mark" first.',
      );
    }
    const tables = Object.values(schema).filter((value) => is(value, PgTable) && value !== schema.demoMark);
    await tx.execute(sql`truncate ${sql.join(tables, sql`, `)}`);
    await tx.insert(schema.users).values(demoAccounts);
    await tx.insert(schema.accounts).values(credentials);
    await addDemoGroups(tx, now);
  });
}

/** Adds the groups of the start state, with the same functions as the app, so that the same rules apply. */
export async function addDemoGroups(tx: Transaction, now: Date) {
  for (const { people, asking = [], booking = "not_booked", ...group } of demoGroups(now)) {
    const [organiser, ...others] = people.map(demoId);
    await addGroup(tx, organiser!, group, now);
    for (const student of others) await confirmStudent(tx, student, group, now);
    await tx.update(schema.groups).set({ booking }).where(eq(schema.groups.id, group.id));
    for (const student of asking) await addRequest(tx, demoId(student), { ...group, organiserId: organiser! });
  }
  // Nobody needs news about what they did themselves.
  await tx
    .update(schema.notifications)
    .set({ isRead: true })
    .where(inArray(schema.notifications.kind, ["created", "joined"]));
  // What happened before a trip that is over was read back then.
  await tx
    .update(schema.notifications)
    .set({ isRead: true, createdAt: sql`${schema.groups.departsAt} - interval '2 days'` })
    .from(schema.groups)
    .where(and(eq(schema.groups.id, schema.notifications.groupId), lte(schema.groups.departsAt, now)));
}

async function isMarkedAsDemo(database: Database) {
  return (await database.$count(schema.demoMark)) > 0;
}
