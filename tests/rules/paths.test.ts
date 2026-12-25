import { expect, test } from "vitest";
import { HOME_PATH, SIGN_IN_PATH, SIGN_UP_PATH, pathAfterSignIn, withNext } from "@/rules/paths";

test.each([SIGN_IN_PATH, SIGN_UP_PATH] as const)("the wanted page survives the way through %s", (path) => {
  const wanted = "/groups/12?from=chat&name=a b#members";
  const next = new URL(withNext(path, wanted), "http://localhost").searchParams.get("next");
  expect(pathAfterSignIn(next)).toBe("/groups/12?from=chat&name=a%20b#members");
});

test.each([
  undefined,
  null,
  "",
  ["/profile", "/other"],
  "profile",
  "https://evil.example/profile",
  "//evil.example",
  "///evil.example",
  "/\\evil.example",
  "/\t/evil.example",
  "/\n\\evil.example",
  "javascript:alert(1)",
  "//",
  // Harmless at first sight. Browsers tidy them up to "//evil.example".
  "/.//evil.example",
  "/a/..//evil.example",
  "/%2e//evil.example",
  "/./\\evil.example",
])("%j does not lead away from the site", (next) => {
  expect(pathAfterSignIn(next)).toBe(HOME_PATH);
});

test("no combination of characters leads away from the site", () => {
  const pieces = ["/", "/", "\\", ".", "..", "%2e", "%2f", "%5c", "\t", "\n", " ", "a", "@", ":", "?", "#", "evil.example"];
  const away: string[] = [];
  for (let count = 0; count < 50_000; count++) {
    const next = `/${Array.from({ length: 1 + (count % 7) }, () => pieces[Math.floor(Math.random() * pieces.length)]).join("")}`;
    const path = pathAfterSignIn(next);
    if (!URL.canParse(path, "http://localhost") || new URL(path, "http://localhost").host !== "localhost") away.push(next);
  }
  expect(away).toEqual([]);
});
