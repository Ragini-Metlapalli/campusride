import { toNextJsHandler } from "better-auth/next-js";
import { apiRoute } from "@/server/api-route";
import { auth } from "@/server/auth";

/*
 * Better Auth offers many more addresses, such as those that change a name or a password.
 * Its documentation opens all of them at once with one "[...all]" route. Here, only signing up,
 * in, and out have a route, so the rest cannot be reached. The dummy accounts are shared, so a
 * user who could change a password would lock out everyone else (REQ-2).
 */
export const POST = apiRoute(toNextJsHandler(auth).POST);
