import { APIError } from "better-auth/api";
import { NextResponse, type NextRequest } from "next/server";
import { serverProblem } from "@/messages";
import {
  PUBLIC_API_PATHS,
  PUBLIC_PATHS,
  SIGN_IN_PATH,
  UNAVAILABLE_PATH,
  pathAfterSignIn,
  withNext,
} from "@/rules/paths";
import { auth } from "@/server/auth";

/**
 * Runs before every page and API route. Signed-out users can use what is listed as public in
 * paths.ts, and nothing else (REQ-1). So a new page or route is protected without anyone having
 * to think of it.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isPublicPage = PUBLIC_PATHS.includes(pathname);

  // Signing up, in, and out has to work without a session.
  if (PUBLIC_API_PATHS.includes(pathname)) return NextResponse.next();

  const visit = await readVisit(request.headers);
  if (!visit) {
    // The session could not be checked, for example because the database is down, so only the
    // public pages stay open.
    if (isPublicPage) return NextResponse.next();
    if (isApi) return NextResponse.json({ message: serverProblem }, { status: 503 });
    return NextResponse.rewrite(new URL(UNAVAILABLE_PATH, request.url), {
      status: 503,
      // Browsers must not cache this answer, or people would still see it after the page works again.
      headers: { "cache-control": "no-store" },
    });
  }

  const { response: session, headers } = visit;
  let response: NextResponse;
  if (session && isPublicPage) {
    response = NextResponse.redirect(new URL(pathAfterSignIn(searchParams.get("next")), request.url));
  } else if (session || isPublicPage) {
    response = NextResponse.next();
  } else if (isApi) {
    response = NextResponse.json({ message: "You’re signed out. Please sign in and try again." }, { status: 401 });
  } else {
    response = NextResponse.redirect(new URL(withNext(SIGN_IN_PATH, pathname + search), request.url));
  }

  // This visit started the signed-in time again, so the browser has to keep its cookie longer.
  for (const cookie of headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}

/** The session, if there is one, and the cookies for it. Nothing if the database cannot be asked. */
async function readVisit(headers: Headers) {
  try {
    return await auth.api.getSession({ headers, returnHeaders: true });
  } catch (error) {
    // The session ended at this very moment, for example by signing out in another tab.
    if (error instanceof APIError && error.statusCode === 401) return { response: null, headers: new Headers() };
    return null;
  }
}

export const config = {
  // Everything except the files that Next.js serves for the pages themselves.
  matcher: "/((?!_next/static/|_next/image$|icon\\.svg$).*)",
};
