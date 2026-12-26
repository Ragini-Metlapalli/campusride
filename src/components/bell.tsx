"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NOTIFICATIONS_PATH } from "@/rules/paths";
import { BellIcon } from "./icons";
import { useWhileSeen } from "./use-while-seen";

/**
 * Leads to the notifications, and shows how many are new. It is on every page and asks for the number by
 * itself. Loading the page again for it could throw away what someone is entering in a form.
 */
export function Bell({ unread = 0 }: { unread?: number }) {
  const [count, setCount] = useState(unread);
  // When the page loads again, it brings along the latest number.
  const [lastUnread, setLastUnread] = useState(unread);
  if (unread !== lastUnread) {
    setLastUnread(unread);
    setCount(unread);
  }
  // Whoever opens the list has seen what is in it.
  if (usePathname() === NOTIFICATIONS_PATH && count > 0) setCount(0);

  useWhileSeen(async (signal) => {
    const answer = await fetch("/api/notifications/unread", { signal }).catch(() => null);
    const news = answer?.ok ? await answer.json().catch(() => null) : null;
    if (news) setCount(news.unread);
  });

  return (
    <Link href={NOTIFICATIONS_PATH} className="relative grid size-11 place-content-center rounded-lg text-xl hover:bg-paper">
      <BellIcon />
      <span className="sr-only">Notifications{count > 0 && `, ${count} new`}</span>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-0.5 min-w-5 rounded-full bg-ink px-1 text-center text-xs leading-5 font-bold text-white"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
