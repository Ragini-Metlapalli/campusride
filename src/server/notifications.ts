import { and, desc, eq, inArray } from "drizzle-orm";
import { wordsFor } from "@/rules/notifications";
import { db } from "./db";
import { groups, notifications, users } from "./db/schema";
import { selectGroups } from "./groups";
import { withoutValues } from "./reason-of";

/** What has happened to a user, newest first, in words. Each one leads to its group (REQ-17). */
export function findNotifications(userId: string, now: Date) {
  return withoutValues(async () => {
    const found = await db
      .select({
        id: notifications.id,
        kind: notifications.kind,
        groupId: notifications.groupId,
        person: users.name,
        withdrawnFrom: notifications.withdrawnFrom,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .leftJoin(users, eq(users.id, notifications.personId))
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt), desc(notifications.id));

    const ids = new Set(found.flatMap(({ groupId, withdrawnFrom }) => [groupId, ...withdrawnFrom]));
    const about = new Map((await selectGroups().where(inArray(groups.id, [...ids]))).map((group) => [group.id, group]));
    return found.map(({ person, withdrawnFrom, ...notification }) => {
      const { kind, groupId } = notification;
      const organisers = withdrawnFrom.flatMap((id) => about.get(id)?.organiser ?? []);
      return { ...notification, ...wordsFor({ kind, person, group: about.get(groupId)!, withdrawnFrom: organisers }, now) };
    });
  });
}

/** The number at the bell. */
export function countUnread(userId: string) {
  return withoutValues(async () =>
    db.$count(notifications, and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
  );
}

/** Marks what a user has seen. Notifications of others stay as they are, whatever is sent along. */
export async function markAsRead(userId: string, ids: number[]) {
  const areYours = and(eq(notifications.userId, userId), inArray(notifications.id, ids));
  await db.update(notifications).set({ isRead: true }).where(areYours);
}
