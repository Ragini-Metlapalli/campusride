"use client";

import { useEffect, useRef, useState } from "react";
import { LANDING_PATH } from "@/rules/paths";
import { send } from "./send";
import { forgetAllDrafts } from "./use-draft";

function leave() {
  forgetAllDrafts();
  // A full page load, so that no private page stays in the browser's memory.
  window.location.assign(LANDING_PATH);
}

export function SignOutButton() {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const otherTabs = useRef<BroadcastChannel>(null);

  // Signing out counts for all tabs. Otherwise, the next person at this computer would find the pages of this
  // one in them, and what was entered there.
  useEffect(() => {
    const channel = new BroadcastChannel("signed-out");
    channel.onmessage = leave;
    otherTabs.current = channel;
    return () => channel.close();
  }, []);

  async function signOut() {
    if (state === "busy") return;
    setState("busy");
    const { ok } = await send("/api/auth/sign-out");

    if (!ok) return setState("failed");
    otherTabs.current!.postMessage("signed out");
    leave();
  }

  // The message goes away by itself. Whoever tries again gets a new one for the full time.
  useEffect(() => {
    if (state !== "failed") return;
    const timer = setTimeout(() => setState("idle"), 8_000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <span className="relative">
      <button
        type="button"
        onClick={signOut}
        aria-disabled={state === "busy"}
        className="min-h-11 rounded-lg px-2 font-medium whitespace-nowrap hover:bg-paper aria-disabled:cursor-wait aria-disabled:opacity-60 sm:px-3"
      >
        Sign out
      </button>
      {/* Below the header, where there is room for it, and for the notice that there is no connection. */}
      <span
        role="alert"
        className="absolute top-full right-0 z-20 mt-12 w-64 rounded-lg border border-line bg-white p-3 text-sm text-danger shadow-lg empty:hidden"
      >
        {state === "failed" && "We couldn’t sign you out. Check your connection and try again."}
      </span>
    </span>
  );
}
