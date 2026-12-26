import type { Metadata } from "next";
import { KeepFresh } from "@/components/keep-fresh";
import { NotificationList } from "@/components/notification-list";
import { PageMessage } from "@/components/page-message";
import { formatAgo } from "@/rules/time";
import { requireUser } from "@/server/current-user";
import { findNotifications } from "@/server/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const now = new Date();
  const notifications = await findNotifications(user.id, now);
  if (notifications.length === 0) {
    return (
      <>
        <KeepFresh />
        <PageMessage title="No notifications yet">When someone joins your ride or replies to your request, you’ll see it here.</PageMessage>
      </>
    );
  }
  return (
    <div className="mx-auto max-w-2xl py-8 sm:py-10">
      <KeepFresh />
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Notifications</h1>
      <NotificationList
        items={notifications.map(({ id, groupId, title, text, isRead, createdAt }) => ({
          id,
          groupId,
          title,
          text,
          isRead,
          when: formatAgo(createdAt, now),
        }))}
      />
    </div>
  );
}
