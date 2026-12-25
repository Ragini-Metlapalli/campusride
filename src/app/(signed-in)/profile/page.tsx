import type { Metadata } from "next";
import { requireUser } from "@/server/current-user";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();

  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="text-2xl font-bold tracking-tight">Your profile</h1>
      <dl className="mt-6 divide-y divide-line rounded-xl border border-line bg-white px-5">
        <Detail label="Name" value={user.name} />
        <Detail label="Email" value={user.email} />
        <Detail label="Phone number" value={user.phone} />
      </dl>
      <p className="mt-4 text-sm text-muted">
        This is a demo account with a made-up phone number, so these details can’t be edited.
      </p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="py-4 sm:flex sm:gap-4">
      <dt className="text-muted sm:w-40 sm:shrink-0">{label}</dt>
      <dd className="font-medium wrap-anywhere">{value || "Not added yet"}</dd>
    </div>
  );
}
