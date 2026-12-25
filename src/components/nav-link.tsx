"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A link in the navigation that shows when its page is the open one. */
export function NavLink({ href, children }: { href: string; children: string }) {
  const isOpen = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={isOpen ? "page" : undefined}
      className="flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-paper aria-[current=page]:underline aria-[current=page]:decoration-cab aria-[current=page]:decoration-4 aria-[current=page]:underline-offset-8"
    >
      {children}
    </Link>
  );
}
