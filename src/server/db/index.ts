import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/env";
import * as schema from "./schema";

// One pool for the whole server. Next.js loads this file more than once: for proxy.ts, for the
// pages, and again after every saved file while developing.
const shared = globalThis as { databasePool?: Pool };
shared.databasePool ??= createPool();

export const db = drizzle(shared.databasePool, { schema });

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Anything that can run queries: the database itself, or a transaction in progress. */
export type Database = typeof db | Transaction;

function createPool() {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 5_000,
    // Without this, a page would load forever when the database cannot be reached.
    connectionTimeoutMillis: 10_000,
  });
  // Vercel pauses the app between visits. This closes idle connections first, because they would
  // be dead afterwards. Anywhere else it does nothing.
  attachDatabasePool(pool);
  // The database may close a connection that nobody is using. Without a listener, that would
  // stop the whole server. The next query simply opens a new one.
  pool.on("error", (error) => console.error("An unused database connection was lost:", error.message));
  // The same while a connection is in use. The query that was waiting for it fails as well, and says so.
  pool.on("connect", (client) => client.on("error", () => {}));
  return pool;
}
