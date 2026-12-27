"use client";

import { useEffect, useState } from "react";

/**
 * Lets a screen reader say what has just changed on a page, also when it changed by itself. The line is always there,
 * because a screen reader misses a text that arrives together with its element. When the page opens, and a few seconds
 * after each change, it is empty. Otherwise, people would hear twice what they are about to read.
 */
export function Announcement({ children: text }: { children: string }) {
  const [last, setLast] = useState(text);
  const [isNew, setIsNew] = useState(false);
  if (text !== last) {
    setLast(text);
    setIsNew(true);
  }
  useEffect(() => {
    if (!isNew) return;
    const timer = setTimeout(() => setIsNew(false), 5_000);
    return () => clearTimeout(timer);
  }, [isNew, last]);
  return (
    <p role="status" className="sr-only">
      {isNew && text}
    </p>
  );
}
