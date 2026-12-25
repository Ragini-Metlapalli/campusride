"use client";

import { useState } from "react";
import { LANDING_PATH } from "@/rules/paths";

export function SignOutButton() {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function signOut() {
    setState("busy");
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }).catch(() => null);

    // A full page load, so that no private page stays in the browser's memory.
    if (response?.ok) window.location.assign(LANDING_PATH);
    else setState("failed");
  }

  return (
    <>
      <button
        type="button"
        onClick={signOut}
        disabled={state === "busy"}
        className="min-h-11 rounded-lg px-3 font-medium hover:bg-paper disabled:opacity-60"
      >
        {state === "busy" ? "Signing out…" : "Sign out"}
      </button>
      <span role="alert" className="text-sm text-danger empty:hidden">
        {state === "failed" && "We couldn’t sign you out. Check your connection and try again."}
      </span>
    </>
  );
}
