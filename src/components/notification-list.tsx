"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { groupPath } from "@/rules/paths";
import { send } from "./send";

type Item = { id: number; groupId: string; title: string; text: string; when: string; isRead: boolean };

/** Whoever opens this list has seen what is in it. What was new stays marked until they leave. */
export function NotificationList({ items }: { items: Item[] }) {
  const [news, setNews] = useState<number[]>([]);

  const unread = items.flatMap(({ id, isRead }) => (isRead || news.includes(id) ? [] : id));
  if (unread.length > 0) setNews([...news, ...unread]);

  const latest = news.join();
  useEffect(() => {
    if (!latest) return;
    void send("/api/notifications/read", { ids: latest.split(",").map(Number) });
  }, [latest]);

  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-white">
      {items.map(({ id, groupId, title, text, when, isRead }) => {
        const isNew = !isRead || news.includes(id);
        return (
          <li key={id}>
            <Link href={groupPath(groupId)} className="flex gap-3 p-4 hover:bg-paper sm:px-5">
              <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${isNew ? "border-2 border-ink bg-cab" : ""}`} />
              <span className="min-w-0">
                <span className={`block wrap-anywhere ${isNew ? "font-bold" : "font-medium"}`}>
                  {isNew && <span className="sr-only">New: </span>}
                  {title}
                </span>
                <span className="block wrap-anywhere">{text}</span>
                <span className="block text-sm text-muted">{when}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
