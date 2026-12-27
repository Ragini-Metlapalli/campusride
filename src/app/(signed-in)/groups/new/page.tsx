import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormCard } from "@/components/form-card";
import { GroupForm } from "@/components/group-form";
import { RouteLine } from "@/components/route-line";
import { timeBeforeDeparture } from "@/rules/groups";
import { SEARCH_PATH } from "@/rules/paths";
import { formatMoment } from "@/rules/time";
import { editPath, readTrip, withTrip } from "@/rules/trip-address";
import { tripInput } from "@/rules/trips";
import { requireUser } from "@/server/current-user";

export const metadata: Metadata = { title: "Create a ride" };

export default async function NewGroupPage({ searchParams }: PageProps<"/groups/new">) {
  const user = await requireUser();
  const params = await searchParams;
  // A group starts with a search, so that the student sees first whether one exists already (REQ-5).
  if (!("date" in params)) redirect(SEARCH_PATH);

  const now = new Date();
  const draft = readTrip(params);
  const { data: trip } = tripInput(now).safeParse(draft);
  // The search also explains what is missing or wrong.
  if (!trip) redirect(withTrip(SEARCH_PATH, draft));

  return (
    <div className="mx-auto max-w-xl py-8 sm:py-12">
      <h1 className="text-3xl font-bold tracking-tight">Create a ride</h1>
      <p className="mt-2 mb-6 text-muted">
        Others going your way can join until {timeBeforeDeparture} before you leave. When you’re ready, book a cab or an auto in any app.
      </p>
      <FormCard>
        <GroupForm key={user.id} userId={user.id} trip={draft} now={now.getTime()}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="mb-3 font-semibold">
                {formatMoment(trip.departsAt, now)}
              </p>
              <RouteLine trip={trip} />
            </div>
            <Link href={editPath(draft)} className="-mt-2 py-2 text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
              Change<span className="sr-only"> the trip</span>
            </Link>
          </div>
        </GroupForm>
      </FormCard>
    </div>
  );
}
