import { Suspense, type ReactNode } from "react";
import { Bell } from "@/components/bell";
import { SignedInFrame } from "@/components/signed-in-frame";
import { requireUser } from "@/server/current-user";
import { countUnread } from "@/server/notifications";

export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInFrame
      bell={
        // The page does not wait for the number.
        <Suspense fallback={<Bell />}>
          <BellWithCount />
        </Suspense>
      }
    >
      {children}
    </SignedInFrame>
  );
}

/**
 * This is on every page, so it must never keep one from working. If something is wrong, it is just the
 * bell, and the page itself says what the problem is, or leads to signing in.
 */
async function BellWithCount() {
  const unread = await requireUser()
    .then(({ id }) => countUnread(id))
    .catch(() => 0);
  return <Bell unread={unread} />;
}
