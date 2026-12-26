import Link from "next/link";
import type { ReactNode } from "react";
import { alreadyRiding } from "@/messages";
import { groupPath } from "@/rules/paths";
import { formatMoment, inSentence } from "@/rules/time";
import { endsOf, type Trip } from "@/rules/trips";

/** Says that the student is already in a group for this journey, and leads to it (REQ-8). */
export function YourGroups({
  groups,
  now,
  children,
}: {
  groups: (Trip & { id: string })[];
  now: Date;
  /** What the student could do about it. */
  children?: ReactNode;
}) {
  if (groups.length === 0) return null;
  return (
    <div className="rounded-xl border-2 border-cab bg-white p-4">
      <p className="font-semibold">{alreadyRiding}</p>
      <ul>
        {groups.map((group) => (
          <li key={group.id}>
            <Link href={groupPath(group.id)} className="inline-block py-2 font-medium wrap-anywhere underline underline-offset-4">
              View your ride to {endsOf(group).to}: {inSentence(formatMoment(group.departsAt, now))}
            </Link>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
