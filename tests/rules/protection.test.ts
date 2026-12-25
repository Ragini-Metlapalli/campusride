import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { beforeEach, expect, test, vi } from "vitest";
import { POST as signOutRoute } from "@/app/api/auth/sign-out/route";
import { config, proxy } from "@/proxy";
import { HOME_PATH } from "@/rules/paths";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { sessions } from "@/server/db/schema";
import { person } from "../steps/people";
import { cookieFrom, request, sendSignIn } from "./requests";

const day = 24 * 60 * 60 * 1000;
const priya = person("Priya");

/** Where the user ends up: the address of a redirect, or "let through". */
function outcome(response: Response) {
  const location = response.headers.get("location");
  if (location) return location.replace(new URL(location).origin, "");
  return response.headers.get("x-middleware-next") ? "let through" : response.status;
}

let cookie: string;
beforeEach(async () => {
  await db.delete(sessions);
  cookie = cookieFrom(await sendSignIn(priya));
});

/** Moves the last visit of the only session into the past. */
const lastVisitWas = (milliseconds: number) =>
  db.update(sessions).set({ expiresAt: new Date(Date.now() - milliseconds + 7 * day) });

const daysLeft = async () => {
  const [session] = await db.select().from(sessions);
  return session && (session.expiresAt.getTime() - Date.now()) / day;
};

test("TEST-3: signed out, every page except the public ones leads to the sign-in page and back", async () => {
  for (const path of ["/", "/sign-in", "/sign-up"]) {
    expect(outcome(await proxy(request(path))), path).toBe("let through");
  }

  expect(outcome(await proxy(request("/profile")))).toBe("/sign-in?next=%2Fprofile");
  expect(outcome(await proxy(request("/not-built-yet?a=1&b=2")))).toBe("/sign-in?next=%2Fnot-built-yet%3Fa%3D1%26b%3D2");
  expect(outcome(await proxy(request("/unavailable")))).toBe("/sign-in?next=%2Funavailable");
  expect(outcome(await proxy(request("/sign-in/other")))).toBe("/sign-in?next=%2Fsign-in%2Fother");
});

test("TEST-3: signed out, the API refuses and returns no data", async () => {
  for (const path of ["/api/profile", "/api/not-built-yet", "/api/auth/get-session", "/api/auth/sign-in/email/more"]) {
    const response = await proxy(request(path));
    expect(response.status, path).toBe(401);
    expect(await response.json()).toEqual({ message: "You’re signed out. Please sign in and try again." });
  }
});

test("a made-up or changed cookie does not count as signed in", async () => {
  const [name, value = ""] = cookie.split("=");
  for (const forged of ["made-up", value.slice(0, -4), `x${value}`]) {
    expect(outcome(await proxy(request("/profile", { headers: { cookie: `${name}=${forged}` } })))).toBe(
      "/sign-in?next=%2Fprofile",
    );
  }
});

test("signed in, the public pages lead on into the app", async () => {
  const headers = { cookie };
  expect(outcome(await proxy(request("/profile", { headers })))).toBe("let through");
  expect(outcome(await proxy(request("/", { headers })))).toBe(HOME_PATH);
  expect(outcome(await proxy(request("/sign-up", { headers })))).toBe(HOME_PATH);
  expect(outcome(await proxy(request("/sign-in?next=%2Fgroups%2F1", { headers })))).toBe("/groups/1");
  expect(outcome(await proxy(request("/sign-in?next=%2F%2Fevil.example", { headers })))).toBe(HOME_PATH);
});

test("every visit starts the seven days again, in the database and in the browser", async () => {
  await lastVisitWas(6.9 * day);
  const response = await proxy(request("/profile", { headers: { cookie } }));

  expect(outcome(response)).toBe("let through");
  expect(await daysLeft()).toBeCloseTo(7, 2);
  expect(response.headers.getSetCookie()).toEqual([
    expect.stringMatching(new RegExp(`^${cookie.split("=")[0]}=.+; Max-Age=${(7 * day) / 1000};.*HttpOnly`)),
  ]);

  // A second visit on the same day starts the seven days again, too.
  await lastVisitWas(60 * 1000);
  await proxy(request("/profile", { headers: { cookie } }));
  expect(await daysLeft()).toBeCloseTo(7, 5);
});

test("after more than seven days away, they have to sign in again", async () => {
  await lastVisitWas(7 * day + 1000);
  const response = await proxy(request("/profile", { headers: { cookie } }));
  expect(outcome(response)).toBe("/sign-in?next=%2Fprofile");
  expect(response.headers.getSetCookie().join()).toContain("Max-Age=0");
});

test("signing out ends the session itself, so an old copy of the cookie is worthless", async () => {
  const response = await signOutRoute(request("/api/auth/sign-out", { method: "POST", body: "{}", headers: { cookie } }));
  expect(response.status).toBe(200);
  expect(await db.$count(sessions)).toBe(0);
  expect(outcome(await proxy(request("/profile", { headers: { cookie } })))).toBe("/sign-in?next=%2Fprofile");
});

test("a session that is deleted stops working at the next request", async () => {
  await db.delete(sessions).where(eq(sessions.userId, priya.id));
  expect(outcome(await proxy(request("/profile", { headers: { cookie } })))).toBe("/sign-in?next=%2Fprofile");
});

test("a session that ends while it is being checked counts as signed out, not as an error", async () => {
  vi.spyOn(auth.api, "getSession").mockRejectedValueOnce(new APIError("UNAUTHORIZED"));
  expect(outcome(await proxy(request("/profile", { headers: { cookie } })))).toBe("/sign-in?next=%2Fprofile");
});

test("when the session cannot be checked, only the public pages stay open", async () => {
  const fail = () => vi.spyOn(auth.api, "getSession").mockRejectedValueOnce(new APIError("INTERNAL_SERVER_ERROR"));

  fail();
  expect(outcome(await proxy(request("/", { headers: { cookie } })))).toBe("let through");

  fail();
  const page = await proxy(request("/profile", { headers: { cookie } }));
  expect(page.status).toBe(503);
  expect(page.headers.get("x-middleware-rewrite")).toMatch(/\/unavailable$/);
  expect(page.headers.get("cache-control")).toBe("no-store");

  fail();
  expect((await proxy(request("/api/profile", { headers: { cookie } }))).status).toBe(503);
});

test("the check runs for every address except the files of the pages", () => {
  const isChecked = (url: string) => unstable_doesMiddlewareMatch({ config, url });
  for (const url of ["/", "/sign-in", "/profile", "/profile.txt", "/api", "/api/groups", "/groups/a.png", "/_next/data/x.json", "/icon.svg/x", "/_next/image/x"]) {
    expect(isChecked(url), url).toBe(true);
  }
  for (const url of ["/_next/static/chunks/main.js", "/_next/image?url=x", "/icon.svg"]) {
    expect(isChecked(url), url).toBe(false);
  }
});
