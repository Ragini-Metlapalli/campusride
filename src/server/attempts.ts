import { and, count, eq, inArray, lt, lte, sql } from "drizzle-orm";
import { db, type Database } from "./db";
import { attempts } from "./db/schema";

/**
 * Counts an attempt, unless there have already been "max" of them in the last "window" seconds.
 * Then it is refused, and "retryAfter" says in how many seconds the next one is possible.
 *
 * Better Auth can count by itself, but starts again only after a whole window without any
 * attempt. Students on campus share one network address, so that would lock them out although
 * they are below the limit.
 */
export async function countAttempt(key: string, { window, max }: { window: number; max: number }) {
  return db.transaction(async (tx) => {
    // One at a time for each key. Otherwise attempts at the same moment would all see the same
    // count, and all get through.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);

    const windowStart = sql`now() - make_interval(secs => ${window})`;
    await tx.delete(attempts).where(and(eq(attempts.key, key), lte(attempts.at, windowStart)));

    const [recent] = await tx
      .select({
        count: count(),
        secondsUntilNext: sql<number>`ceil(extract(epoch from min(${attempts.at}) - (${windowStart})))::int`,
      })
      .from(attempts)
      .where(eq(attempts.key, key));

    if (recent && recent.count >= max) {
      return { allowed: false, retryAfter: recent.secondsUntilNext };
    }
    await tx.insert(attempts).values({ key });
    await deleteOldAttempts(tx);
    return { allowed: true, retryAfter: null };
  });
}

/**
 * No limit looks back further than a day, so every new attempt deletes the ones that are older,
 * together with their network addresses. Rows that another attempt is deleting right now are
 * skipped, so that attempts never wait for each other.
 */
async function deleteOldAttempts(database: Database) {
  const old = database
    .select({ id: attempts.id })
    .from(attempts)
    .where(lt(attempts.at, sql`now() - interval '1 day'`))
    .for("update", { skipLocked: true });
  await database.delete(attempts).where(inArray(attempts.id, old));
}
