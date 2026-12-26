"use client";

import { useOffline } from "next/offline";

/**
 * Appears while there is no connection, below the header or at the top of the screen. There it covers no
 * message and no button, and nothing has to make room for it. The page itself stays as it is. It waits
 * for a second, because a single request that gets lost is over before anyone needs to know.
 */
export function OfflineNotice() {
  return (
    <div role="status" className="sticky top-0 z-30 h-0">
      {useOffline() && (
        <p className="animate-late bg-ink px-4 py-1 text-center text-xs font-medium text-white sm:text-sm">
          You’re offline. We’ll update when you’re back.
        </p>
      )}
    </div>
  );
}
