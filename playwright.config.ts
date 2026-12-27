import "./tests/test-env";
import { defineConfig, devices } from "@playwright/test";

const port = process.env.TEST_PORT ?? "3100";
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests/browser",
  outputDir: "./test-results",
  globalSetup: "./tests/prepare-test-database.ts",
  // All tests use the same database, so they take turns. It also keeps the memory they need small.
  workers: 1,
  timeout: 15_000,
  reporter: "list",
  // No traces: they would write the passwords that the tests type to the disk.
  use: { baseURL, screenshot: "only-on-failure", trace: "off" },
  webServer: {
    // The finished app, as users get it. Run "npm run build" first.
    command: `npx next start --port ${port}`,
    url: baseURL,
    env: { DATABASE_URL: process.env.DATABASE_URL!, BETTER_AUTH_URL: baseURL },
  },
  projects: [
    { name: "sign in", testMatch: "sign-in.setup.ts" },
    { name: "computer", use: devices["Desktop Chrome"], dependencies: ["sign in"] },
    { name: "phone", use: devices["Pixel 7"], dependencies: ["sign in"], testMatch: "pages.spec.ts" },
    // Not part of "npm run check", because they take as long again, and need another download each. WebKit is the
    // engine of Safari. It takes longer to measure a page, so its tests get more time.
    { name: "firefox", use: devices["Desktop Firefox"], dependencies: ["sign in"] },
    { name: "safari", use: devices["Desktop Safari"], dependencies: ["sign in"], timeout: 60_000 },
    { name: "iphone", use: devices["iPhone 15"], dependencies: ["sign in"], timeout: 60_000 },
  ],
});
