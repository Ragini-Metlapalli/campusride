import Link from "next/link";
import { alreadyRiding } from "@/messages";
import { groupPath } from "@/rules/paths";
import { formatDay, formatTime } from "@/rules/time";
import { endsOf, type Trip } from "@/rules/trips";

/** Says that the student is already in a group for this journey, and leads to it (REQ-8). */
export function YourGroups({ groups, now }: { groups: (Trip & { id: string })[]; now: Date }) {
  if (groups.length === 0) return null;
  return (
    <div className="mt-4 rounded-xl border-2 border-cab bg-white p-4">
      <p className="font-semibold">{alreadyRiding}</p>
      <ul>
        {groups.map((group) => (
          <li key={group.id}>
            <Link href={groupPath(group.id)} className="inline-block py-2 font-medium wrap-anywhere underline underline-offset-4">
              Open your group to {endsOf(group).to}: {formatDay(group.departsAt, now)}, {formatTime(group.departsAt)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
