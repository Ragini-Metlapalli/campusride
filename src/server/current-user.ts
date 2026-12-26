import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SIGN_IN_PATH } from "@/rules/paths";
import { auth } from "./auth";
import { reasonOf } from "./reason-of";

/** The signed-in person who sent a request, or nothing. */
export async function findUser(headers: Headers) {
  const session = await auth.api.getSession({
    headers,
    // proxy.ts has just extended the session. Only it can send the new cookie to the browser.
    query: { disableRefresh: true },
  });
  return session?.user;
}

export type User = NonNullable<Awaited<ReturnType<typeof findUser>>>;

/**
 * The signed-in person, for pages. proxy.ts already keeps signed-out users away, but every
 * page asks for itself as well, so that no single mistake can expose anything.
 */
export const requireUser = cache(async () => {
  const user = await findUser(await headers()).catch((error) => {
    throw new Error(`The session could not be read. ${reasonOf(error)}`);
  });
  if (!user) redirect(SIGN_IN_PATH);
  return user;
});
