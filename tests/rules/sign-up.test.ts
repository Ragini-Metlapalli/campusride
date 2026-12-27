import { eq, notLike, sql } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { serverProblem } from "@/messages";
import { proxy } from "@/proxy";
import { settings } from "@/settings";
import { db } from "@/server/db";
import { accounts, sessions, users } from "@/server/db/schema";
import { person } from "../steps/people";
import { cookieFrom, newAddress, request, sendSignIn, sendSignUp } from "./requests";

const kiran = { name: "Kiran Das", email: "kiran@campusride.example", password: "made-up-password" };

// Deletes the accounts that a test created, and keeps the dummy accounts.
afterEach(() => db.delete(users).where(notLike(users.id, "demo-%")));

const accountOf = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0];

test("TEST-96: someone who signs up is signed in at once, and can sign in again later", async () => {
  const response = await sendSignUp({ ...kiran, name: "  Kiran Das ", email: "Kiran@CampusRide.example" });
  expect(response.status).toBe(200);
  const visit = await proxy(request("/profile", { headers: { cookie: cookieFrom(response) } }));
  expect(visit.headers.get("x-middleware-next")).toBe("1");

  expect(await accountOf(kiran.email)).toMatchObject({ name: "Kiran Das", role: "student" });
  expect((await sendSignIn(kiran)).status).toBe(200);
  expect((await sendSignIn({ ...kiran, password: "another-password" })).status).toBe(401);
});

test("TEST-4: whatever is sent along, a new account is an ordinary student with a number that cannot exist", async () => {
  const response = await sendSignUp({
    ...kiran,
    id: "chosen-id",
    role: "admin",
    phone: "9876543210",
    image: "https://evil.example/track.png",
    emailVerified: true,
    createdAt: "2000-01-01T00:00:00Z",
    rememberMe: false,
    callbackURL: "https://evil.example",
  });
  expect(response.status).toBe(200);

  const account = (await accountOf(kiran.email))!;
  expect(account).toMatchObject({ role: "student", image: null, emailVerified: false });
  expect(account.phone).toMatch(/^0\d{9}$/);
  expect(account.id).not.toBe("chosen-id");
  expect(account.createdAt.getFullYear()).toBeGreaterThan(2000);
  // "rememberMe: false" would end the session with the browser.
  expect(response.headers.getSetCookie().join()).toContain("Max-Age=604800");
});

test.each([
  ["nothing at all", null, "Please enter your name, email, and password."],
  ["a list", [kiran], "Please enter your name, email, and password."],
  ["no name", { ...kiran, name: undefined }, "Please enter your name."],
  ["only spaces as a name", { ...kiran, name: "   " }, "Please enter your name."],
  ["a name that is too long", { ...kiran, name: "a".repeat(51) }, "Please use a name with up to 50 characters."],
  ["code in the name", { ...kiran, name: "<b>Kiran</b>" }, "Please use only letters"],
  ["a line break in the name", { ...kiran, name: "Kiran\nDas" }, "Please use only letters"],
  ["text that turns around in the name", { ...kiran, name: "Kiran\u202eDas" }, "Please use only letters"],
  ["an invisible name", { ...kiran, name: "\u3164" }, "Please use only letters"],
  ["an invisible character in the name", { ...kiran, name: "Kiran\u034fDas" }, "Please use only letters"],
  ["only a joiner as a name", { ...kiran, name: "\u200d" }, "Please enter your name."],
  ["only dots as a name", { ...kiran, name: "..." }, "Please enter your name."],
  ["a pile of accents in the name", { ...kiran, name: `K${"\u0301".repeat(49)}` }, "Please use only letters"],
  ["no email", { ...kiran, email: undefined }, "Please enter a valid email address."],
  ["a malformed email", { ...kiran, email: "kiran@campusride" }, "Please enter a valid email address."],
  ["an endless email", { ...kiran, email: `${"k".repeat(300)}@campusride.example` }, "Please enter a valid email address."],
  ["a number as the email", { ...kiran, email: 12 }, "Please enter a valid email address."],
  ["a password that is too short", { ...kiran, password: "1234567" }, "Please use a password with at least 8 characters."],
  ["an endless password", { ...kiran, password: "p".repeat(129) }, "Please use a password with up to 128 characters."],
])("TEST-96: %s is refused with a message, and nothing is saved", async (_, body, message) => {
  const before = await db.$count(users);
  const response = await sendSignUp(body);
  expect(response.status).toBe(400);
  expect((await response.json()).message).toContain(message);
  expect(response.headers.getSetCookie()).toEqual([]);
  expect(await db.$count(users)).toBe(before);
});

test.each([
  "Sinéad O’Connor-Rao",
  "രാജ് കുമാർ",
  "ಕಿರಣ್",
  "राज कुमार",
  "தமிழ்ச்செல்வி",
  "తేజస్విని",
  "ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ",
  "অনন্যা সেন",
  "محمد علی",
  "Nguyễn Thị Ánh".normalize("NFD"),
  "ශ්\u200dරීමතී",
  "Test Student 2",
  "D. Rao (CS)",
])("%s is a valid name", async (name) => {
  expect((await sendSignUp({ ...kiran, name })).status).toBe(200);
  expect((await accountOf(kiran.email))!.name).toBe(name);
});

test("TEST-96: an email that is taken is refused, and the account behind it stays as it is", async () => {
  const priya = person("Priya");
  const before = await accountOf(priya.email);

  const response = await sendSignUp({ name: "Someone Else", email: priya.email.toUpperCase(), password: "my-own-password" });
  expect(response.status).toBe(409);
  expect((await response.json()).message).toBe("There’s already an account with this email. Sign in instead, or use a different email.");
  expect(response.headers.getSetCookie()).toEqual([]);

  expect(await accountOf(priya.email)).toEqual(before);
  expect((await sendSignIn(priya)).status).toBe(200);
  expect((await sendSignIn({ email: priya.email, password: "my-own-password" })).status).toBe(401);
});

test("several sign-ups with the same email at the same moment create one account", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const responses = await Promise.all(Array.from({ length: 5 }, () => sendSignUp(kiran)));
  expect(responses.filter(({ ok }) => ok)).toHaveLength(1);

  const account = (await accountOf(kiran.email))!;
  expect(await db.$count(users, eq(users.email, kiran.email))).toBe(1);
  expect(await db.$count(accounts, eq(accounts.userId, account.id))).toBe(1);
  expect(await db.$count(sessions, eq(sessions.userId, account.id))).toBe(1);
  expect((await sendSignIn(kiran)).status).toBe(200);
});

test("when saving fails halfway, no part of the account is left behind", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await db.execute(sql`alter table accounts rename to hidden_accounts`);
  try {
    const response = await sendSignUp(kiran);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: serverProblem });
  } finally {
    await db.execute(sql`alter table hidden_accounts rename to accounts`);
  }
  expect(await accountOf(kiran.email)).toBeUndefined();
  expect(log.mock.calls.flat().map(String).join()).not.toContain(kiran.email);
  expect((await sendSignUp(kiran)).status).toBe(200);
});

test("signing up has the same limit as signing in, and is refused from other websites", async () => {
  const headers = { "x-forwarded-for": newAddress() };
  const taken = { ...kiran, email: person("Priya").email };
  for (let count = 1; count <= settings.signIn.attemptsPerMinute; count++) {
    expect((await sendSignUp(taken, headers)).status, `attempt ${count}`).toBe(409);
  }
  const blocked = await sendSignUp(kiran, headers);
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get("x-retry-after"))).toBeGreaterThan(0);

  expect((await sendSignUp(kiran, { origin: "https://evil.example" })).status).toBe(403);
  expect(await accountOf(kiran.email)).toBeUndefined();
});
