"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonStyles } from "./button-styles";
import { send } from "./send";
import { useIsReady } from "./use-is-ready";

/**
 * Joins the group. Whatever the answer is, the page then shows how things stand now.
 * This part stays on the page even when nobody can join any more. Otherwise the reason, such as that
 * someone else got the last seat, would disappear together with the button.
 */
export function JoinButton({ groupId, isAccepting }: { groupId: string; isAccepting: boolean }) {
  const [problem, setProblem] = useState("");
  const alert = useRef<HTMLDivElement>(null);
  const [isBusy, startJoining] = useTransition();
  const isReady = useIsReady();
  const router = useRouter();

  // The message can be longer than the button that was there before, and must not end below the navigation.
  useEffect(() => {
    if (problem) alert.current?.scrollIntoView({ block: "nearest" });
  }, [problem]);

  const join = () =>
    startJoining(async () => {
      const { ok, status, answer } = await send(`/api/groups/${groupId}/join`);
      setProblem(ok ? "" : answer.message);
      // Without a connection, or if the site has a problem, there is nothing new to show either.
      if (status > 0 && status < 500) startJoining(() => router.refresh());
    });

  return (
    <div className="grid gap-3">
      <div ref={alert} role="alert" className="font-medium text-danger empty:hidden">
        {problem}
      </div>
      {isAccepting && (
        <button type="button" onClick={join} disabled={!isReady || isBusy} className={buttonStyles.primary}>
          {isBusy ? "Joining…" : "Join this group"}
        </button>
      )}
    </div>
  );
}
