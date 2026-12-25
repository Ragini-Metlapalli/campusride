import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SIGN_IN_PATH } from "@/rules/paths";
import { auth } from "./auth";
import { reasonOf } from "./reason-of";

/**
 * The signed-in person, for pages. proxy.ts already keeps signed-out visitors away, but every
 * page asks for itself as well, so that no single mistake can expose anything.
 */
export const requireUser = cache(async () => {
  const session = await auth.api
    .getSession({
      headers: await headers(),
      // proxy.ts has just extended the session. Only it can send the new cookie to the browser.
      query: { disableRefresh: true },
    })
    .catch((error) => {
      throw new Error(`The session could not be read. ${reasonOf(error)}`);
    });
  if (!session) redirect(SIGN_IN_PATH);
  return session.user;
});
