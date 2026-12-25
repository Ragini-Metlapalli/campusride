import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { LANDING_PATH } from "@/rules/paths";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader homePath={LANDING_PATH} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4">{children}</main>
    </>
  );
}
