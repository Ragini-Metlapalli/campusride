import Link from "next/link";
import { HOME_PATH } from "@/rules/paths";
import { buttonStyles } from "./button-styles";
import { PageMessage } from "./page-message";

/** Shown for an address that leads nowhere, such as an old link to a group. */
export function NotFoundMessage() {
  return (
    <PageMessage
      title="Page not found"
      action={
        <Link href={HOME_PATH} className={buttonStyles.primary}>
          Find a ride
        </Link>
      }
    >
      Sorry, we couldn’t find that page. The link may be out of date.
    </PageMessage>
  );
}
