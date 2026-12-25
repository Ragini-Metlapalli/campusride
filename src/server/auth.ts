import { randomInt } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { env } from "@/env";
import { settings } from "@/settings";
import { countAttempt } from "./attempts";
import { db } from "./db";
import * as schema from "./db/schema";
import { reasonOf } from "./reason-of";

const attemptLimit = { window: 60, max: settings.signIn.attemptsPerMinute };

export const auth = betterAuth({
  appName: "CampusRide",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  // "transaction" makes sure that signing up saves the account with its password, or nothing.
  database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true, transaction: true }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: settings.signUp.minPasswordLength,
    maxPasswordLength: settings.signUp.maxPasswordLength,
  },

  user: {
    additionalFields: {
      // "input: false" means that nobody can send these from outside.
      phone: { type: "string", required: false, input: false },
      role: { type: ["student", "admin"], required: true, defaultValue: "student", input: false },
    },
  },

  databaseHooks: {
    user: { create: { before: async (user) => ({ data: { ...user, phone: madeUpPhoneNumber() } }) } },
    // Better Auth would store the network address and the browser of everyone who signs in.
    // CampusRide does not need them.
    session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
  },

  session: {
    expiresIn: settings.signIn.daysSinceLastVisit * 24 * 60 * 60,
    // Every visit starts the days again. Once a minute is enough, because Next.js also loads
    // pages in advance, and each of those requests would otherwise write to the database.
    updateAge: 60,
  },

  // Better Auth refuses requests from other websites, but switches this check off when it notices
  // a test run. This line keeps it on.
  advanced: { disableOriginCheck: false },

  rateLimit: {
    // Without this, the limit would only work in production.
    enabled: true,
    customStorage: { consume: countAttempt },
    customRules: {
      "/sign-in/email": attemptLimit,
      "/sign-up/email": attemptLimit,
      "/**": false,
    },
  },

  // Better Auth would write a failed query with all its values to the log, such as an email
  // address. So it hands errors to the routes instead, and logs only the reason.
  onAPIError: { throw: true },
  logger: {
    log: (level, message, error) => console[level](`Better Auth: ${message}`, error ? reasonOf(error) : ""),
  },
});

/** Ten digits that start with 0. No such number exists, so nobody can message a stranger (REQ-2). */
function madeUpPhoneNumber() {
  return randomInt(1_000_000_000).toString().padStart(10, "0");
}
