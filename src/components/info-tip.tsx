"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { InfoIcon } from "./icons";

/**
 * A small "i" that explains something. The text appears while a mouse is over it, after a tap, and
 * when the keyboard reaches it. Screen readers read it together with the button.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const tip = useRef<HTMLSpanElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  // A tap opens and closes it. Safari does not move the focus to a button that is tapped, so the focus
  // cannot decide this.
  useEffect(() => {
    if (!isOpen) return;
    const close = ({ target }: Event) => !tip.current?.contains(target as Node) && setIsOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [isOpen]);

  return (
    <span ref={tip} className="group/tip relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        onClick={() => setIsOpen(!isOpen)}
        onBlur={() => setIsOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && event.currentTarget.blur()}
        className="flex size-8 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:text-ink"
      >
        <InfoIcon />
      </button>
      <span
        id={id}
        role="tooltip"
        className={`absolute top-full left-1/2 z-20 w-60 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-left text-sm font-normal text-white transition-opacity group-hover/tip:visible group-hover/tip:opacity-100 group-has-focus-visible/tip:visible group-has-focus-visible/tip:opacity-100 ${isOpen ? "" : "invisible opacity-0"}`}
      >
        {children}
      </span>
    </span>
  );
}
