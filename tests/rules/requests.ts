import { randomInt } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as signInRoute } from "@/app/api/auth/sign-in/email/route";
import { POST as signUpRoute } from "@/app/api/auth/sign-up/email/route";
import { env } from "@/env";
import { person } from "../steps/people";

/** A network address that no other test uses, so that the tests do not share a limit. */
export function newAddress() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

export function request(path: string, { headers, ...init }: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(new URL(path, env.BETTER_AUTH_URL), {
    ...init,
    headers: { origin: env.BETTER_AUTH_URL, "content-type": "application/json", ...headers },
  });
}

/** Sends the sign-in form the way the browser does, straight to the API. */
export function sendSignIn(body: { email?: string; password?: string }, address = newAddress()) {
  return signInRoute(formRequest("/api/auth/sign-in/email", body, { "x-forwarded-for": address }));
}

/** The same for the sign-up form. The body can be anything, because anyone can send anything. */
export function sendSignUp(body: unknown, headers: Record<string, string> = {}) {
  return signUpRoute(formRequest("/api/auth/sign-up/email", body, { "x-forwarded-for": newAddress(), ...headers }));
}

function formRequest(path: string, body: unknown, headers: Record<string, string>) {
  return request(path, { method: "POST", body: JSON.stringify(body), headers });
}

/** The "cookie" header a browser would send after getting this response. */
export function cookieFrom(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/** Signs a dummy account in. Returns the headers with which it sends its next requests. */
export async function signedIn(firstName: string) {
  return { cookie: cookieFrom(await sendSignIn(person(firstName))) };
}
