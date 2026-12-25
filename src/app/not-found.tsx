import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { PageMessage } from "@/components/page-message";
import { SignedInFrame } from "@/components/signed-in-frame";
import { HOME_PATH } from "@/rules/paths";

export const metadata: Metadata = { title: "Page not found" };

// Only signed-in people get here. proxy.ts sends everyone else to the sign-in page.
export default function NotFound() {
  return (
    <SignedInFrame>
      <PageMessage
        title="Page not found"
        action={
          <Link href={HOME_PATH} className={buttonStyles.primary}>
            Go to your profile
          </Link>
        }
      >
        Sorry, we couldn’t find that page. The link may be out of date.
      </PageMessage>
    </SignedInFrame>
  );
}
