import { eq, sql } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { serverProblem } from "@/messages";
import { settings } from "@/settings";
import { countAttempt } from "@/server/attempts";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { attempts, sessions } from "@/server/db/schema";
import { person } from "../steps/people";
import { newAddress, request, sendSignIn } from "./requests";

const priya = person("Priya");
const limit = settings.signIn.attemptsPerMinute;

/** Lets time pass for the attempts that have been counted so far. */
const wait = (seconds: number) =>
  db.update(attempts).set({ at: sql`${attempts.at} - make_interval(secs => ${seconds})` });

test("TEST-2: a wrong password and an unknown address get exactly the same answer", async () => {
  const wrongPassword = await sendSignIn({ email: priya.email, password: "not-the-password" });
  const unknownAddress = await sendSignIn({ email: "nobody@campusride.example", password: priya.password });

  expect(wrongPassword.status).toBe(401);
  expect(unknownAddress.status).toBe(401);
  expect(await wrongPassword.text()).toBe(await unknownAddress.text());
  expect(wrongPassword.headers.getSetCookie()).toEqual([]);
});

test("TEST-2: attempts beyond the limit are blocked, also with the right password, until the time given", async () => {
  const address = newAddress();
  // Successful attempts count as well.
  for (let count = 1; count <= limit; count++) {
    const response = await sendSignIn({ ...priya, password: count % 2 ? priya.password : "wrong" }, address);
    expect(response.status, `attempt ${count}`).toBe(count % 2 ? 200 : 401);
  }

  const blocked = await sendSignIn(priya, address);
  expect(blocked.status).toBe(429);
  expect(blocked.headers.getSetCookie()).toEqual([]);
  const seconds = Number(blocked.headers.get("x-retry-after"));
  expect(seconds).toBeGreaterThan(0);
  expect(seconds).toBeLessThanOrEqual(60);

  // Somebody else is not affected.
  expect((await sendSignIn(priya)).status).toBe(200);

  await wait(seconds - 5);
  expect((await sendSignIn(priya, address)).status).toBe(429);
  await wait(5);
  expect((await sendSignIn(priya, address)).status).toBe(200);
});

test("attempts at the same moment cannot get past the limit", async () => {
  const address = newAddress();
  const results = await Promise.all(Array.from({ length: limit + 15 }, () => countAttempt(address, { window: 60, max: limit })));
  expect(results.filter(({ allowed }) => allowed)).toHaveLength(limit);
});

test("a steady flow below the limit is never blocked, because a whole campus can share one address", async () => {
  const address = newAddress();
  for (let count = 1; count <= 60; count++) {
    expect(await countAttempt(address, { window: 60, max: limit }), `attempt ${count}`).toMatchObject({ allowed: true });
    await wait(5);
  }
});

test("a session does not say where someone signed in from", async () => {
  await db.delete(sessions);
  await sendSignIn(priya);
  expect(await db.select().from(sessions)).toMatchObject([{ userId: priya.id, ipAddress: null, userAgent: null }]);
});

test("a new attempt deletes all attempts that are older than a day", async () => {
  const [longGone, today, now] = [newAddress(), newAddress(), newAddress()];
  await countAttempt(longGone, { window: 60, max: limit });
  await wait(23 * 60 * 60);
  await countAttempt(today, { window: 60, max: limit });
  await wait(2 * 60 * 60);

  // Several attempts at the same moment, because each of them deletes old ones.
  await Promise.all(Array.from({ length: 8 }, () => countAttempt(now, { window: 60, max: limit })));
  expect(await db.$count(attempts, eq(attempts.key, longGone))).toBe(0);
  expect(await db.$count(attempts, eq(attempts.key, today))).toBe(1);
  expect(await db.$count(attempts, eq(attempts.key, now))).toBe(8);
});

test("a sign-in that comes from another website is refused", async () => {
  const response = await auth.handler(
    request("/api/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify(priya),
      headers: { origin: "https://evil.example", "x-forwarded-for": newAddress() },
    }),
  );
  expect(response.status).toBe(403);
  expect(response.headers.getSetCookie()).toEqual([]);
});

test("when the database fails, the answer is clear and the log holds no email address", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await db.execute(sql`alter table users rename to hidden_users`);
  try {
    const response = await sendSignIn(priya);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: serverProblem });
  } finally {
    await db.execute(sql`alter table hidden_users rename to users`);
  }
  const logged = log.mock.calls.flat().map(String).join("\n");
  expect(logged).toContain('relation "users" does not exist');
  expect(logged).not.toContain(priya.email);
  log.mockRestore();
});
