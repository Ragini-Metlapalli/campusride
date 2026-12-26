import { expect, test, type Browser, type Page } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { hour } from "@/rules/time";
import { db } from "@/server/db";
import { groups, users } from "@/server/db/schema";
import { dateIn, join, resetGroups } from "../steps/groups";
import { bell } from "../steps/notifications";
import { answerSearches, choosePlace, clickMap, showEmptyMap } from "../steps/places";
import { signIn, signOut, signUp } from "../steps/sign-in";

/*
 * TEST-97: new students go through everything that exists, from the landing page to the newest feature,
 * with the mistakes that people make on the way. Every phase adds its part here.
 */

const student = (name: string) => ({ name, email: `${name.split(" ")[0]!.toLowerCase()}@journey.example`, password: "made-up-password" });
const [asha, bala, chitra, devi] = [student("Asha Kulkarni"), student("Bala Murugan"), student("Chitra Sen"), student("Devi Thomas")];

/** The device of a new student, who has never been here. */
async function newDevice(browser: Browser) {
  const context = await browser.newContext();
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
  const page = await context.newPage();
  await showEmptyMap(page);
  await answerSearches(page, () => []);
  return page;
}

async function search(page: Page, { days, time, isWayBack = false }: { days: number; time: string; isWayBack?: boolean }) {
  await page.getByRole("link", { name: "Find a ride" }).click();
  await expect(page.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  // After a click while the page was still loading, React keeps a hidden copy of the form for a moment.
  await expect(page.locator("form")).toHaveCount(1);
  if (isWayBack) await page.getByText("To campus").click();
  await choosePlace(page, "yesvantpur", "Yesvantpur Junction");
  await page.getByLabel("Date").fill(dateIn(days));
  await page.getByLabel("Time").fill(time);
  await page.getByRole("button", { name: "Find groups" }).click();
}

const rowsOf = (page: Page, card: string) => page.locator("section", { has: page.getByRole("heading", { name: card }) }).getByRole("listitem");
const people = (page: Page) => rowsOf(page, "Who’s in");

test("TEST-97: from the landing page to a full cab, and what is left of it afterwards", async ({ browser }) => {
  test.setTimeout(120_000);
  await resetGroups();
  await db.delete(users).where(like(users.email, "%@journey.example"));
  const [ashasPage, balasPage] = [await newDevice(browser), await newDevice(browser)];
  let groupAddress = "";
  let sharedLink = "";

  await test.step("Asha finds the site, and signs up at the second try", async () => {
    await ashasPage.goto("/");
    await expect(ashasPage.getByRole("heading", { level: 1 })).toHaveText("Someone on campus is going your way.");
    await ashasPage.getByRole("link", { name: "Sign up" }).click();
    await signUp(ashasPage, { ...asha, password: "short" });
    await expect(ashasPage.locator("input:invalid")).toHaveCount(1);
    await signUp(ashasPage, asha);
    await expect(ashasPage.getByRole("heading", { name: "Where are you going?" })).toBeVisible();
  });

  await test.step("she has no trips yet, and is led to the search", async () => {
    await ashasPage.getByRole("link", { name: "My trips" }).click();
    await expect(ashasPage.getByRole("heading", { name: "No trips yet" })).toBeVisible();
    await ashasPage.getByRole("main").getByRole("link", { name: "Find a ride" }).click();
  });

  await test.step("she forgets half of the form, and finds no group", async () => {
    await ashasPage.getByRole("button", { name: "Find groups" }).click();
    await expect(ashasPage.getByText("Choose a place from the list, or set the pin on the map.")).toBeVisible();
    await expect(ashasPage.getByText("Choose a time.")).toBeVisible();
    await search(ashasPage, { days: 3, time: "07:00" });
    await expect(ashasPage.getByRole("heading", { name: "No open groups for this trip yet" })).toBeVisible();
  });

  await test.step("she starts a group for three, meets at a gate, and mistypes the fare first", async () => {
    await ashasPage.getByRole("link", { name: "Start a group" }).click();
    await expect(ashasPage.getByRole("main").getByText("Yesvantpur Junction")).toBeVisible();
    await ashasPage.getByRole("button", { name: "Change" }).click();
    await clickMap(ashasPage, "IIIT Bangalore", 60, 30);
    await ashasPage.getByRole("button", { name: "Done" }).click();
    await expect(ashasPage.getByText(/^(\d+ m|[12](\.\d)? km) from campus$/)).toBeVisible();

    await ashasPage.getByText("3", { exact: true }).click();
    await ashasPage.getByLabel("Cab fare").fill("nine hundred");
    await ashasPage.getByRole("button", { name: "Start group" }).click();
    await expect(ashasPage.getByText("Enter a whole amount from ₹1 to ₹50,000, or leave it empty.")).toBeVisible();
    await ashasPage.getByLabel("Cab fare").fill("₹ 900");
    // Many people press a button twice.
    await ashasPage.getByRole("button", { name: "Start group" }).dblclick();
    await expect(ashasPage.getByRole("heading", { name: "Your group is ready" })).toBeVisible();
    await expect(ashasPage.getByText("Your share: about ₹900")).toBeVisible();
    groupAddress = new URL(ashasPage.url()).pathname;
  });

  await test.step("she shares it on WhatsApp", async () => {
    const [whatsApp] = await Promise.all([
      ashasPage.waitForEvent("popup"),
      ashasPage.getByRole("link", { name: "Share on WhatsApp" }).click(),
    ]);
    const text = new URL(whatsApp.url()).searchParams.get("text")!;
    expect(text).toContain("Sharing a cab from IIIT Bangalore to Yesvantpur Junction");
    sharedLink = text.match(/https?:\S+$/)![0];
    await whatsApp.close();
  });

  await test.step("Bala opens the link, signs up first, lands on the group, and joins", async () => {
    await balasPage.goto(sharedLink);
    await expect(balasPage.getByText("Please sign in to continue.")).toBeVisible();
    await expect(balasPage.getByText("Yesvantpur")).toHaveCount(0);
    await balasPage.getByRole("link", { name: "Create an account" }).click();
    await signUp(balasPage, bala);
    await expect(balasPage.getByRole("heading", { name: "Cab to Yesvantpur Junction" })).toBeVisible();
    await expect(balasPage.getByText("Your share: about ₹450")).toBeVisible();
    // Asha has moved the spot, and whoever comes by a link has to know that.
    await expect(balasPage.getByText(/^(\d+ m|[12](\.\d)? km) from campus$/)).toBeVisible();
    await join(balasPage);
    await expect(balasPage.getByRole("heading", { name: "You’re in!" })).toBeVisible();
    await expect(people(balasPage)).toHaveText([/Asha Kulkarni.*Organiser/, /Bala Murugan \(you\)/]);
    await expect(balasPage.getByText("You’ll see everyone’s phone number here an hour before you leave, or as soon as the cab is full.")).toBeVisible();
  });

  await test.step("Asha’s open page shows him by itself", async () => {
    await expect(people(ashasPage).filter({ hasText: "Bala Murugan" })).toBeVisible({ timeout: 13_000 });
    await expect(ashasPage.getByText("Your share: about ₹450")).toBeVisible();
  });

  await test.step("Bala cannot take a second seat for the same trip", async () => {
    await search(balasPage, { days: 3, time: "09:00" });
    await expect(balasPage.getByText("You already have a ride for this trip.")).toBeVisible();
    // Not even when he goes to the form for a new group directly.
    await balasPage.goto(balasPage.url().replace("/search", "/groups/new"));
    await balasPage.getByRole("button", { name: "Start group" }).click();
    await expect(balasPage.getByRole("alert").filter({ hasText: "You already have a ride for this trip." })).toBeVisible();
    await balasPage.getByRole("link", { name: "Open your group" }).click();
    await expect(balasPage).toHaveURL(groupAddress);
  });

  const chitrasPage = await newDevice(browser);
  await test.step("Chitra finds the group by searching for another time, and takes the last seat", async () => {
    await chitrasPage.goto("/sign-up");
    await signUp(chitrasPage, chitra);
    await search(chitrasPage, { days: 3, time: "08:15" });
    const result = chitrasPage.getByRole("listitem");
    await expect(result).toHaveCount(1);
    await expect(result).toContainText("Leaves 1 hour 15 minutes before your time");
    await expect(result).toContainText("from campus");
    await expect(result).toContainText("1 seat left");
    await result.getByRole("link").click();
    await join(chitrasPage);
    await expect(chitrasPage.getByRole("heading", { name: "You’re all set!" })).toBeVisible();
  });

  await test.step("now all three have each other’s numbers, and can chat", async () => {
    await ashasPage.reload();
    for (const page of [ashasPage, chitrasPage]) {
      await expect(page.getByRole("link", { name: /^Chat with/ })).toHaveCount(2);
      await expect(people(page).filter({ hasText: /0\d{9}/ })).toHaveCount(3);
    }
    const [chat] = await Promise.all([
      chitrasPage.waitForEvent("popup"),
      chitrasPage.getByRole("link", { name: "Chat with Asha Kulkarni on WhatsApp" }).click(),
    ]);
    expect(chat.url()).toMatch(/^https:\/\/wa\.me\/910\d{9}$/);
  });

  const devisPage = await newDevice(browser);
  await test.step("Devi is too late: she sees that, but no names and no numbers", async () => {
    await devisPage.goto(sharedLink);
    await devisPage.getByRole("link", { name: "Create an account" }).click();
    await signUp(devisPage, devi);
    await expect(devisPage.getByRole("heading", { name: "This cab is full" })).toBeVisible();
    await expect(devisPage.getByRole("button", { name: "Join this group" })).toBeHidden();
    expect(await devisPage.content()).not.toMatch(/Bala Murugan|Chitra Sen|\b0\d{9}\b/);
    await devisPage.getByRole("link", { name: "Search for this trip" }).click();
    await expect(devisPage.getByRole("heading", { name: "No open groups for this trip yet" })).toBeVisible();
  });

  await test.step("Asha plans the way back, and wants to decide who joins this time", async () => {
    await search(ashasPage, { days: 6, time: "16:00", isWayBack: true });
    await ashasPage.getByRole("link", { name: "Start a group" }).click();
    await ashasPage.getByText("People I accept").click();
    await ashasPage.getByRole("button", { name: "Start group" }).click();
    await expect(ashasPage.getByRole("heading", { name: "Your group is ready" })).toBeVisible();
  });

  await test.step("Bala and Devi ask to join. Until there is an answer, they have no seat", async () => {
    for (const page of [balasPage, devisPage]) {
      await search(page, { days: 6, time: "17:00", isWayBack: true });
      await expect(page.getByRole("listitem")).toContainText("Request to join");
      await page.getByRole("listitem").getByRole("link").click();
      await expect(page.getByText(/^Asha Kulkarni will see your name and email, and can accept or decline\./)).toBeVisible();
      await page.getByRole("button", { name: "Request to join" }).dblclick();
      await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
      await expect(page.getByRole("img", { name: "1 of 4 seats taken" })).toBeVisible();
    }
  });

  await test.step("Asha’s open page shows both by itself. She accepts Bala, and declines Devi", async () => {
    await expect(ashasPage.getByText(devi.email)).toBeVisible({ timeout: 13_000 });
    await bell(ashasPage).click();
    await expect(ashasPage.getByRole("listitem").first()).toContainText("Devi Thomas wants to join your cab");
    await ashasPage.getByRole("listitem").first().getByRole("link").click();
    await expect(ashasPage.getByRole("button", { name: "Accept Bala Murugan" })).toBeVisible();
    // Nobody reads who has asked in less than that, so the buttons do not react before.
    await ashasPage.waitForTimeout(500);
    await ashasPage.getByRole("button", { name: "Accept Bala Murugan" }).click();
    await expect(people(ashasPage)).toHaveText([/Asha Kulkarni/, /Bala Murugan/]);
    await ashasPage.getByRole("button", { name: "Decline Devi Thomas" }).click();
    await expect(rowsOf(ashasPage, "Requests to join")).toHaveText([/Bala Murugan.*Accepted/, /Devi Thomas.*Declined/]);
  });

  await test.step("Bala and Devi are told on their open pages, without doing anything", async () => {
    await expect(balasPage.getByRole("heading", { name: "You’re in!" })).toBeVisible({ timeout: 13_000 });
    await expect(devisPage.getByRole("heading", { name: "Not this time" })).toBeVisible({ timeout: 13_000 });
    await bell(devisPage).click();
    await expect(devisPage.getByRole("listitem")).toContainText("Try another group, or start your own.");
    await expect(bell(devisPage)).toHaveAccessibleName("Notifications");
    await devisPage.context().close();
  });

  await test.step("Bala signs out, and comes back: everything is still there", async () => {
    await signOut(balasPage);
    await balasPage.goto(groupAddress);
    await expect(balasPage.getByText("Please sign in to continue.")).toBeVisible();
    await signIn(balasPage, bala);
    await expect(balasPage.getByRole("heading", { name: "You’re all set!" })).toBeVisible();
    await balasPage.getByRole("link", { name: "My trips" }).click();
    await expect(balasPage.getByRole("listitem")).toHaveText([/7:00\sam.*All set/, /4:00\spm.*2 seats left/]);
    await balasPage.getByRole("link", { name: "Profile" }).click();
    await expect(balasPage.getByText(bala.email)).toBeVisible();
  });

  await test.step("after the cab has left, it is a past trip, and the numbers go private again", async () => {
    const id = groupAddress.split("/").at(-1)!;
    const leftBefore = (hours: number) =>
      db.update(groups).set({ departsAt: new Date(Date.now() - hours * hour) }).where(eq(groups.id, id));

    await leftBefore(1);
    await balasPage.goto(groupAddress);
    await expect(balasPage.getByRole("heading", { name: "Have a good trip!" })).toBeVisible();
    await expect(balasPage.getByRole("link", { name: /^Chat with/ })).toHaveCount(2);

    await leftBefore(25);
    await balasPage.reload();
    await expect(balasPage.getByRole("heading", { name: "That was your ride" })).toBeVisible();
    await expect(balasPage.getByText("This trip is over, so phone numbers are hidden again.")).toBeVisible();
    expect(await balasPage.content()).not.toMatch(/\b0\d{9}\b/);
    await balasPage.getByRole("link", { name: "My trips" }).click();
    await expect(balasPage.getByRole("heading", { name: "Past trips" })).toBeVisible();
  });

  for (const page of [ashasPage, balasPage, chitrasPage]) await page.context().close();
});
