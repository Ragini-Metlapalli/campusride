import Link from "next/link";
import type { ReactNode } from "react";

/** The frame of the sign-in and sign-up pages. Below the form, each leads to the other. */
export function AccountPage({
  title,
  intro,
  children,
  question,
  otherPage,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  question: string;
  otherPage: { path: string; label: string };
}) {
  return (
    <div className="mx-auto max-w-sm py-12 sm:py-20">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {intro && <p className="mt-2 text-balance text-muted">{intro}</p>}
      {children}
      <p className="mt-6 text-muted">
        {question}{" "}
        <Link href={otherPage.path} className="inline-block py-2 font-semibold text-ink underline underline-offset-4">
          {otherPage.label}
        </Link>
      </p>
    </div>
  );
}
