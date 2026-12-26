import { loadEnv } from "vite";

/*
 * Import this first in the settings of a test tool. It reads .env.local, which Next.js would
 * skip here because the tools set NODE_ENV to "test", and points the app at the database for tests.
 */
Object.assign(process.env, loadEnv("test", process.cwd(), ""));

const address = process.env.TEST_DATABASE_URL ?? "";
const url = URL.canParse(address) ? new URL(address) : null;

// The tests empty the database they run against, so it must never be any other one.
if (!url || !["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_test")) {
  throw new Error(
    'TEST_DATABASE_URL has to point to a database on this computer whose name ends in "_test". See .env.example.',
  );
}
process.env.DATABASE_URL = address;

// The tests answer place searches themselves. If one ever asks the real service by accident, it gets no
// answer with this key.
process.env.GEOAPIFY_API_KEY = "key-for-tests";

// Like the live server. On a computer in India, nobody would notice a time that is not turned into Indian time.
process.env.TZ = "UTC";
