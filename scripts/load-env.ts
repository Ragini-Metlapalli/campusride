import nextEnv from "@next/env";

// Import this first in anything that runs outside Next.js, so that it reads .env.local too.
nextEnv.loadEnvConfig(process.cwd());
