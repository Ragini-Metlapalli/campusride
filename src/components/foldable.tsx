"use client";

import { useState, type ReactNode } from "react";
import { buttonStyles } from "./button-styles";

/**
 * A summary with a button that opens the rest below it. The rest is loaded only when it is open,
 * because it can be large, such as a form with a map.
 */
export function Foldable({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <details onToggle={(event) => setIsOpen(event.currentTarget.open)} className="rounded-2xl border border-line bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-4 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{summary}</span>
        <span className={`${buttonStyles.quiet} shrink-0`}>{isOpen ? "Close" : "Change"}</span>
      </summary>
      {isOpen && <div className="p-4 pt-2 sm:px-5 sm:pb-5">{children}</div>}
    </details>
  );
}
