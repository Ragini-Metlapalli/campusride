import { hashPassword } from "better-auth/crypto";
import { is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { readDemoPasswords } from "@/env";
import { db, type Database } from "@/server/db";
import * as schema from "@/server/db/schema";
import { demoAccounts } from "./demo-accounts";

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
export async function resetDemoData() {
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
  });
}

async function isMarkedAsDemo(database: Database) {
  return (await database.$count(schema.demoMark)) > 0;
}
