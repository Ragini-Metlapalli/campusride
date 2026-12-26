import Link from "next/link";
import type { ReactNode } from "react";
import { formatMoment } from "@/rules/time";
import { endsOf, type Trip } from "@/rules/trips";
import { ActionMessage, Actions } from "./action-button";
import { buttonStyles } from "./button-styles";
import { FormCard } from "./form-card";

/**
 * A page that asks before something happens that others notice. It says what happens, and to whom. The page
 * does not update itself, so nothing moves while someone reads it. The server checks everything again. The two
 * buttons stand side by side, so that a longer text above them never puts one in the place of the other.
 */
export function Question({
  title,
  trip,
  now,
  lines,
  keep,
  backTo,
  action,
  children,
}: {
  title: string;
  /** Which ride it is about. */
  trip: Pick<Trip, "direction" | "place" | "departsAt">;
  now: Date;
  /** What happens, one short sentence or two for each line. */
  lines: string[];
  /** What the button says that changes nothing. */
  keep: string;
  backTo: string;
  /** The button that does it. */
  action: ReactNode;
  /** What there is to choose, if anything. */
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-xl py-8 sm:py-12">
      <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">{title}</h1>
      <p className="mt-2 mb-6 wrap-anywhere text-muted">
        Ride to {endsOf(trip).to} · {formatMoment(trip.departsAt, now)}
      </p>
      <FormCard>
        <Actions waits>
          <div className="grid gap-3 wrap-anywhere">
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          {children}
          <div className="mt-6 grid grid-cols-2 gap-3 whitespace-nowrap">
            <Link href={backTo} replace className={`${buttonStyles.quiet} px-2!`}>
              {keep}
            </Link>
            {action}
          </div>
          <p className="mt-4 has-[[role=alert]:empty]:hidden">
            <ActionMessage />
          </p>
        </Actions>
      </FormCard>
    </div>
  );
}
