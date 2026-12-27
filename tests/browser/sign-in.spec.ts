import { expect, test } from "@playwright/test";
import { noConnection } from "@/messages";
import { settings } from "@/settings";
import { person } from "../steps/people";
import { signIn, signOut } from "../steps/sign-in";

const priya = person("Priya");
const home = { name: "Where are you going?" };
const profile = { name: "Your profile" };

test("TEST-1: still signed in after closing the browser, until signing out", async ({ baseURL, playwright, browserName }, testInfo) => {
  // A browser that keeps its data in a folder, like the one people use every day.
  const folder = testInfo.outputPath("browser");
  const openBrowser = () => playwright[browserName].launchPersistentContext(folder, { baseURL });

  let browser = await openBrowser();
  let page = browser.pages()[0]!;
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).click();
  await signIn(page, priya);
  await expect(page.getByRole("heading", home)).toBeVisible();
  await browser.close();

  browser = await openBrowser();
  page = browser.pages()[0]!;
  await page.goto("/");
  await expect(page.getByRole("heading", home)).toBeVisible();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("heading", profile)).toBeVisible();
  await expect(page.getByText(priya.email)).toBeVisible();

  await signOut(page);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await browser.close();
});

test("TEST-2: a wrong password and an unknown address look the same, and the form keeps what was typed", async ({
  page,
}) => {
  await page.goto("/sign-in");
  const message = page.getByText("Incorrect email or password. Please try again.");

  await signIn(page, { email: priya.email, password: "not-the-password" });
  await expect(message).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(priya.email);
  await expect(page.getByLabel("Password")).toHaveValue("not-the-password");

  await signIn(page, { email: "nobody@campusride.example", password: priya.password });
  await expect(message).toBeVisible();
  await expect(page).toHaveURL("/sign-in");
});

test.describe("from an address of its own", () => {
  // Otherwise the attempts of this test would block the others.
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.7" } });

  test("TEST-2: after too many attempts, the message says when to try again", async ({ page, request }) => {
    for (let count = 1; count <= settings.signIn.attemptsPerMinute; count++) {
      const response = await request.post("/api/auth/sign-in/email", {
        data: { email: priya.email, password: "not-the-password" },
      });
      expect(response.status(), `attempt ${count}`).toBe(401);
    }
    await page.goto("/sign-in");
    await signIn(page, priya);
    await expect(page.getByText(/^Too many attempts\. Please try again in (1 second|[1-5]?\d seconds)\.$/)).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
  });
});

test("someone who has to wait for one second does not read “1 seconds”", async ({ page }) => {
  await page.route("**/api/auth/sign-in/email", (route) => route.fulfill({ status: 429, headers: { "x-retry-after": "1" }, json: {} }));
  await page.goto("/sign-in");
  await signIn(page, priya);
  await expect(page.getByText("Too many attempts. Please try again in 1 second.", { exact: true })).toBeVisible();
});

test("TEST-3: a page opened while signed out appears after signing in", async ({ page }) => {
  await page.goto("/profile?from=a%20link");
  await expect(page.getByText("Please sign in to continue.")).toBeVisible();
  await signIn(page, priya);
  await expect(page.getByRole("heading", profile)).toBeVisible();
  const { pathname, searchParams } = new URL(page.url());
  expect({ pathname, from: searchParams.get("from") }).toEqual({ pathname: "/profile", from: "a link" });
});

test("TEST-3: the API refuses signed-out users", async ({ request }) => {
  const response = await request.get("/api/profile");
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ message: "You’re signed out. Please sign in and try again." });
});

test("a link to the sign-in page cannot lead on to another website", async ({ page }) => {
  await page.goto("/sign-in?next=//evil.example/profile");
  await signIn(page, priya);
  await expect(page.getByRole("heading", home)).toBeVisible();
  await expect(page).toHaveURL("/search");
});

test("signing out in one tab closes the pages in all others, and Back shows nothing private", async ({ context, page }) => {
  await page.goto("/sign-in?next=/profile");
  await signIn(page, priya);
  await expect(page.getByRole("heading", profile)).toBeVisible();
  const [profileTab, unknownPage] = [await context.newPage(), await context.newPage()];
  await profileTab.goto("/profile");
  await unknownPage.goto("/not-a-page");
  // A tab only hears about it once its code runs. React then leaves its marks on the buttons.
  const isReady = () => Object.keys(document.querySelector("header button")!).some((key) => key.startsWith("__react"));
  for (const tab of [profileTab, unknownPage]) await tab.waitForFunction(isReady);

  await signOut(page);
  for (const tab of [page, profileTab, unknownPage]) {
    await tab.waitForURL("/");
    await tab.goBack();
    await expect(tab.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(tab.getByText(priya.email)).toBeHidden();
  }
});

test("when the session has ended while a page was open, a link leads to signing in, and then on", async ({ context, page }) => {
  await page.goto("/sign-in?next=/not-a-page");
  await signIn(page, priya);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await context.clearCookies();
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL("/sign-in?next=%2Fprofile");
});

test("without a connection, the form and the sign-out button say what to do", async ({ context, page }) => {
  await page.goto("/sign-in");
  await context.setOffline(true);
  await signIn(page, priya);
  await expect(page.getByText(noConnection)).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveValue(priya.password);

  await context.setOffline(false);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", home)).toBeVisible();

  await context.setOffline(true);
  await page.getByRole("button", { name: "Sign out" }).click();
  const message = page.getByText("We couldn’t sign you out. Check your connection and try again.");
  await expect(message).toBeVisible();
  // On a phone, there is no room for it in the header.
  await page.setViewportSize({ width: 360, height: 740 });
  const [header, box] = [(await page.getByRole("banner").boundingBox())!, (await message.boundingBox())!];
  expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
  expect(box.x).toBeGreaterThanOrEqual(0);
  await context.setOffline(false);
  await signOut(page);
});
