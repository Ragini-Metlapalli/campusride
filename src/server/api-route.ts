import type { ZodError } from "zod";
import { env } from "@/env";
import { serverProblem, signedOut } from "@/messages";
import { problemsOf } from "@/rules/problems";
import { findUser, type User } from "./current-user";
import { reasonOf } from "./reason-of";
import { Refusal } from "./refusal";

/** Wraps an API route, so that an unexpected error becomes a clear answer and one line in the log. */
export function apiRoute<Rest extends unknown[]>(route: (request: Request, ...rest: Rest) => Promise<Response>) {
  return async (request: Request, ...rest: Rest) => {
    try {
      return await route(request, ...rest);
    } catch (error) {
      if (error instanceof Refusal) return refuse(error.status, error.message, error.more);
      console.error(`${new URL(request.url).pathname} failed: ${reasonOf(error)}`);
      return refuse(500, serverProblem);
    }
  };
}

/** Browsers say which website a request comes from. Other websites must not act for someone who is signed in here. */
function isFromElsewhere(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(env.BETTER_AUTH_URL).origin;
}

/**
 * Like apiRoute, but for a route that needs a signed-in user. proxy.ts already refuses everyone else,
 * but every route asks for itself as well, so that no single mistake can expose anything.
 */
export function userRoute<Rest extends unknown[]>(
  route: (request: Request, user: User, ...rest: Rest) => Promise<Response>,
) {
  return apiRoute(async (request: Request, ...rest: Rest) => {
    if (isFromElsewhere(request)) return refuse(403, "This request came from another website, so we ignored it.");
    const user = await findUser(request.headers);
    return user ? route(request, user, ...rest) : refuse(401, signedOut);
  });
}

/** Says no, with a message for the user, and anything else that the page needs to know. */
export function refuse(status: number, message: string, more: object = {}) {
  return Response.json({ message, ...more }, { status });
}

/** The answer to a form that is not filled in correctly. "problems" has a message for each field. */
export function refuseInput(error: ZodError) {
  return refuse(400, "Please check the marked fields.", { problems: problemsOf(error) });
}
