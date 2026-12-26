"use client";

import { useEffect, useState } from "react";
import { LANDING_PATH } from "@/rules/paths";
import { send } from "./send";

export function SignOutButton() {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function signOut() {
    setState("busy");
    const { ok } = await send("/api/auth/sign-out");

    // A full page load, so that no private page stays in the browser's memory.
    if (ok) window.location.assign(LANDING_PATH);
    else setState("failed");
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
        disabled={state === "busy"}
        className="min-h-11 rounded-lg px-3 font-medium hover:bg-paper disabled:opacity-60"
      >
        {state === "busy" ? "Signing out…" : "Sign out"}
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
