import { and, count, eq, gt, inArray, lt, lte, sql } from "drizzle-orm";
import { db, type Database } from "./db";
import { attempts } from "./db/schema";

/** At most "max" attempts in any "window" seconds. */
type Limit = { window: number; max: number };

/**
 * Counts an attempt, unless there have already been too many. Then it is refused, and "retryAfter"
 * says in how many seconds the next one is possible. A key can have several limits, for example
 * one for a minute and one for a day. Each attempt is saved once, and counts towards all of them.
 *
 * Better Auth can count by itself, but starts again only after a whole window in which it let
 * nobody through. Students on campus share one network address, so that would lock them out although
 * they are below the limit.
 */
export async function countAttempt(key: string, limit: Limit | Limit[]) {
  const limits = [limit].flat();
  const longestWindow = Math.max(...limits.map(({ window }) => window));

  return db.transaction(async (tx) => {
    // One at a time for each key. Otherwise attempts at the same moment would all see the same
    // count, and all get through.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    await tx.delete(attempts).where(and(eq(attempts.key, key), lte(attempts.at, secondsAgo(longestWindow))));

    let retryAfter: number | null = null;
    for (const { window, max } of limits) {
      const [recent] = await tx
        .select({
          count: count(),
          secondsUntilNext: sql<number>`ceil(extract(epoch from min(${attempts.at}) - ${secondsAgo(window)}))::int`,
        })
        .from(attempts)
        .where(and(eq(attempts.key, key), gt(attempts.at, secondsAgo(window))));
      if (recent && recent.count >= max) retryAfter = Math.max(retryAfter ?? 0, recent.secondsUntilNext);
    }
    if (retryAfter !== null) return { allowed: false, retryAfter };

    await tx.insert(attempts).values({ key });
    await deleteOldAttempts(tx);
    return { allowed: true, retryAfter: null };
  });
}

const secondsAgo = (seconds: number) => sql`(now() - make_interval(secs => ${seconds}))`;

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
