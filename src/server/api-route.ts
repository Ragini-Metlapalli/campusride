import { serverProblem } from "@/messages";
import { reasonOf } from "./reason-of";

/** Wraps an API route, so that an unexpected error becomes a clear answer and one line in the log. */
export function apiRoute(route: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      return await route(request);
    } catch (error) {
      console.error(`${new URL(request.url).pathname} failed: ${reasonOf(error)}`);
      return Response.json({ message: serverProblem }, { status: 500 });
    }
  };
}
