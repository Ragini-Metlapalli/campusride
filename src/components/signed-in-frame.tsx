import type { ReactNode } from "react";
import { HOME_PATH, PROFILE_PATH, SEARCH_PATH, TRIPS_PATH } from "@/rules/paths";
import { Bell } from "./bell";
import { CabIcon, PersonIcon, SearchIcon } from "./icons";
import { NavLink } from "./nav-link";
import { SignOutButton } from "./sign-out-button";
import { SiteHeader } from "./site-header";

/** What surrounds every page for signed-in people: the navigation, and space for the page. */
export function SignedInFrame({ bell = <Bell />, children }: { bell?: ReactNode; children: ReactNode }) {
  return (
    <>
      <SiteHeader homePath={HOME_PATH}>
        <div className="flex items-center gap-x-1">
          {/* On a phone, the navigation is at the bottom, where a thumb reaches it. */}
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 border-t border-line bg-white sm:static sm:flex sm:border-0"
          >
            <NavLink href={SEARCH_PATH} icon={<SearchIcon />}>
              Find a ride
            </NavLink>
            <NavLink href={TRIPS_PATH} icon={<CabIcon />}>
              My trips
            </NavLink>
            <NavLink href={PROFILE_PATH} icon={<PersonIcon />}>
              Profile
            </NavLink>
          </nav>
          {bell}
          <SignOutButton />
        </div>
      </SiteHeader>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 sm:pb-8">{children}</main>
    </>
  );
}
