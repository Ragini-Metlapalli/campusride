import type { ReactNode } from "react";
import { HOME_PATH } from "@/rules/paths";
import { NavLink } from "./nav-link";
import { SignOutButton } from "./sign-out-button";
import { SiteHeader } from "./site-header";

/** What surrounds every page for signed-in people: the navigation, and space for the page. */
export function SignedInFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader homePath={HOME_PATH}>
        <nav aria-label="Main" className="flex flex-wrap items-center justify-end gap-x-1">
          <NavLink href="/profile">Profile</NavLink>
          <SignOutButton />
        </nav>
      </SiteHeader>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4">{children}</main>
    </>
  );
}
