import type { Metadata } from "next";
import { NotFoundMessage } from "@/components/not-found-message";
import { SignedInFrame } from "@/components/signed-in-frame";

export const metadata: Metadata = { title: "Page not found" };

// Only signed-in people get here. proxy.ts sends everyone else to the sign-in page.
export default function NotFound() {
  return (
    <SignedInFrame>
      <NotFoundMessage />
    </SignedInFrame>
  );
}
