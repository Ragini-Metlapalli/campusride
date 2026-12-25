import { toNextJsHandler } from "better-auth/next-js";
import { apiRoute } from "@/server/api-route";
import { auth } from "@/server/auth";

export const POST = apiRoute(toNextJsHandler(auth).POST);
