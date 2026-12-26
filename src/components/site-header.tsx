import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import icon from "@/app/icon.svg";
import { OfflineNotice } from "./offline-notice";

/** The bar at the top of every page. The children are the navigation. */
export function SiteHeader({ homePath, children }: { homePath: string; children?: ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:gap-4">
          <Link href={homePath} className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <Image src={icon} alt="" className="size-8" />
            CampusRide
          </Link>
          {children}
        </div>
      </header>
      <OfflineNotice />
    </>
  );
}
