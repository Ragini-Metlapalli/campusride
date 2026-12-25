import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/server/db";
import { markAsDemo, resetDemoData } from "../scripts/demo-data";

/**
 * Runs once before all tests and builds the database from nothing, because a test run that was
 * interrupted can leave it in any state. test-env.ts makes sure that it is the one for tests.
 */
export default async function prepareTestDatabase() {
  await db.execute(sql`drop schema if exists public, drizzle cascade; create schema public`);
  await migrate(db, { migrationsFolder: "drizzle" });
  await markAsDemo();
  await resetDemoData();
  await db.$client.end();
}
