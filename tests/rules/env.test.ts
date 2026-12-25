import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readDemoPasswords } from "@/env";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

test("a missing or wrong variable is named, without repeating any value", async () => {
  vi.stubEnv("DATABASE_URL", "mysql://someone:very-secret@localhost/campusride");
  vi.stubEnv("BETTER_AUTH_SECRET", "short-secret");
  vi.stubEnv("BETTER_AUTH_URL", undefined);

  const error: Error = await import("@/env").then(
    () => expect.fail("The values should have been refused."),
    (reason) => reason,
  );
  expect(error.message).toContain("DATABASE_URL");
  expect(error.message).toContain("BETTER_AUTH_SECRET");
  expect(error.message).toContain("BETTER_AUTH_URL");
  expect(error.message).not.toMatch(/very-secret|short-secret/);
});

test("passwords of dummy accounts cannot be left out or be short", () => {
  vi.stubEnv("DEMO_STUDENT_PASSWORD", "");
  vi.stubEnv("DEMO_ADMIN_PASSWORD", "12345678901");
  expect(readDemoPasswords).toThrow(/DEMO_STUDENT_PASSWORD[\s\S]*DEMO_ADMIN_PASSWORD/);
});
