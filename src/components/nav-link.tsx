"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** A link in the navigation that shows when its page is the open one. The icon is only for phones. */
export function NavLink({ href, icon, children }: { href: string; icon: ReactNode; children: string }) {
  const isOpen = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={isOpen ? "page" : undefined}
      className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-3 text-xs font-medium text-muted aria-[current=page]:text-ink sm:min-h-11 sm:rounded-lg sm:text-base sm:text-ink sm:hover:bg-paper sm:aria-[current=page]:underline sm:aria-[current=page]:decoration-cab sm:aria-[current=page]:decoration-4 sm:aria-[current=page]:underline-offset-8"
    >
      <span className="rounded-full px-4 py-0.5 text-lg in-aria-[current=page]:bg-cab sm:hidden">{icon}</span>
      {children}
    </Link>
  );
}
