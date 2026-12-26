import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { noConnection, noSeatForNow } from "@/messages";
import { groupPath, NOTIFICATIONS_PATH, TRIPS_PATH } from "@/rules/paths";
import { day, formatMoment, fromIndianTime, inSentence, minute } from "@/rules/time";
import { db } from "@/server/db";
import { groups, notifications } from "@/server/db/schema";
import { askToJoin, createGroup, joinGroup } from "@/server/groups";
import { countUnread } from "@/server/notifications";
import { test } from "../steps/devices";
import { ask, dateIn, memberOf, openResults, resetGroups, tripAt } from "../steps/groups";
import { bell } from "../steps/notifications";
import { person } from "../steps/people";

/*
 * What people would notice at once about requests and notifications, and what no other test looks at. A
 * reviewer found these gaps by making mistakes in the code on purpose. Each test here fails with at least
 * one of those mistakes.
 */

test.beforeEach(resetGroups);

const row = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });
const early = groupPath("demo-station-early");
const lateCab = "demo-airport-after-midnight";

/** A new group of Meera's, in which she decides who joins. */
const meerasGroup = (seats: number, fare?: number) =>
  createGroup(person("Meera").id, { ...tripAt(40 * day), joining: "approval", seats, fare });

/** The group leaves soon, so it is closed now, and requests have run out. */
const leavesSoon = (id: string) => db.update(groups).set({ departsAt: new Date(Date.now() + 50 * minute) }).where(eq(groups.id, id));

test.describe("a student who waits for an answer", () => {
  test("still reads when the request ends, and what the ride would cost with them in it", async ({ as }) => {
    const rohan = await as("Rohan");
    await ask(rohan, early);
    const end = inSentence(formatMoment(fromIndianTime(dateIn(2), "16:45"), new Date()));
    await expect(rohan.getByText(`If there’s no reply by ${end}, your request expires.`)).toBeVisible();
    await expect(rohan.getByText("Your share: about ₹350")).toBeVisible();
    await expect(rohan.getByText("Estimate: ₹700 for the cab, split between 2 with you.")).toBeVisible();
    await rohan.goto(TRIPS_PATH);
    await expect(row(rohan, "5:45 pm")).toContainText("Your share: about ₹350");
  });

  test("is not told to join, and does not see the list of the organiser", async ({ as }) => {
    const rohan = await as("Rohan");
    await ask(rohan, early);
    await expect(rohan.getByText(/Join to see everyone|Requests to join/)).toHaveCount(0);
  });

  test("is not sent away while all seats are taken, and neither is whoever has one of them", async ({ as }) => {
    const [rohan, priya] = [await as("Rohan"), await as("Priya")];
    const id = await meerasGroup(2);
    await askToJoin(person("Rohan").id, id);
    await memberOf(id, "Priya", tripAt(40 * day));
    for (const page of [rohan, priya]) await page.goto(groupPath(id));
    await expect(rohan.getByRole("heading", { name: "Request sent" })).toBeVisible();
    await expect(priya.getByRole("heading", { name: "You’re all set!" })).toBeVisible();
    for (const page of [rohan, priya]) await expect(page.getByText(/Still need a ride|Other groups for this trip/)).toHaveCount(0);
  });

  test("finds the request in My trips, also without any other trip, and reads what to do in the meantime", async ({ as }) => {
    // Meera is in a cab to the airport that night, so this one goes somewhere else.
    const place = { name: "Mysuru Palace", latitude: 12.3052, longitude: 76.6552 };
    const trip = { ...tripAt(0), place, departsAt: fromIndianTime(dateIn(1), "18:00") };
    await askToJoin(person("Ananya").id, await createGroup(person("Meera").id, { ...trip, joining: "approval", seats: 4 }));
    const ananya = await as("Ananya");
    await ananya.goto(TRIPS_PATH);
    const end = formatMoment(fromIndianTime(dateIn(1), "17:00"), new Date()).replace("Tomorrow", "tomorrow");
    await expect(row(ananya, "6:00 pm")).toContainText(`Waiting for a reply until ${end}`);
    await expect(ananya.getByText(/^While you wait, you can send requests to other groups too, or join one right away\./)).toBeVisible();
    await expect(ananya.getByText("Nothing planned right now.")).toHaveCount(0);
  });
});

test("My trips has seats and waiting requests in one list, soonest first", async ({ as }) => {
  await joinGroup(person("Ananya").id, "demo-airport-last-seat");
  await askToJoin(person("Ananya").id, "demo-station-early");
  await joinGroup(person("Ananya").id, "demo-back-to-campus");
  const ananya = await as("Ananya");
  await ananya.goto(TRIPS_PATH);
  await expect(ananya.getByRole("listitem")).toHaveText([/^5:45\spm/, /^10:30\spm/, /^2:00\spm/]);
});

test("My trips does not promise a seat, or a share, in a group that did not answer in time", async ({ as }) => {
  const id = await meerasGroup(4, 1_000);
  await askToJoin(person("Ananya").id, id);
  await leavesSoon(id);
  const ananya = await as("Ananya");
  await ananya.goto(TRIPS_PATH);
  await expect(row(ananya, "Request expired")).toContainText("1 of 4 seats taken");
  await expect(row(ananya, "Request expired")).toContainText("About ₹1,000");
});

test("My trips says when a cab leaves soon", async ({ as }) => {
  await joinGroup(person("Ananya").id, lateCab);
  await leavesSoon(lateCab);
  const ananya = await as("Ananya");
  await ananya.goto(TRIPS_PATH);
  await expect(ananya.getByRole("listitem")).toContainText("Leaving soon");
});

test("in a cab with free seats that leaves soon, nobody reads that all seats are taken", async ({ as }) => {
  await leavesSoon(lateCab);
  const meera = await as("Meera");
  await meera.goto(groupPath(lateCab));
  await expect(meera.getByText("It’s almost time to go. Say hi, and agree on where to meet.")).toBeVisible();
});

test("before joining, a student reads how many are in, and that the others will see their name", async ({ as }) => {
  const priya = await as("Priya");
  await priya.goto(groupPath(lateCab));
  await expect(priya.getByText("Organised by Arjun Menon, with 1 more.")).toBeVisible();
  await expect(priya.getByText(/^The others will see your name\. Your number stays private until the cab is full/)).toBeVisible();
});

test("an organiser who decides does not read Request to join on their own trip, and can still say yes while seats are free", async ({ as }) => {
  const karthik = await as("Karthik");
  await karthik.goto(TRIPS_PATH);
  await expect(row(karthik, "5:45 pm")).toContainText("Your group");
  await expect(karthik.getByText(/Request to join|Requested/)).toHaveCount(0);
  await karthik.goto(early);
  await expect(karthik.getByRole("button", { name: "Accept Arjun Menon" })).toBeVisible();
  await expect(karthik.getByText(noSeatForNow)).toHaveCount(0);
});

test("a student who asks again does not read that they are not waiting", async ({ as }) => {
  const rohan = await as("Rohan");
  await rohan.clock.install();
  await rohan.goto(groupPath(await meerasGroup(4)));
  const [ask, cancel] = [rohan.getByRole("button", { name: "Request to join" }), rohan.getByRole("button", { name: "Cancel request" })];
  await ask.click();
  // The server gets the first one, but its reply never arrives. So Rohan presses again.
  await rohan.route("**/withdraw", (route) => route.fetch().then(() => route.abort()), { times: 1 });
  await cancel.click();
  await expect(rohan.getByText(noConnection)).toBeVisible();
  await cancel.click();
  await expect(ask).toBeVisible();

  await ask.click();
  await expect(rohan.getByRole("heading", { name: "Request sent" })).toBeVisible();
  await expect(rohan.getByText(/This request is already closed/)).toHaveCount(0);
});

// Nobody can leave a group before phase 4 (ISSUE-22), so this one only happens from then on.
test("when a seat opens up, nobody reads any more that there is none", async ({ as }) => {
  const [meera, rohan] = [await as("Meera"), await as("Rohan")];
  for (const page of [meera, rohan]) await page.clock.install();
  const id = await meerasGroup(2);
  await askToJoin(person("Ananya").id, id);
  for (const page of [meera, rohan]) await page.goto(groupPath(id));
  const [accept, ask] = [meera.getByRole("button", { name: "Accept Ananya Rao" }), rohan.getByRole("button", { name: "Request to join" })];
  for (const button of [accept, ask]) await expect(button).toBeEnabled();
  await memberOf(id, "Priya", tripAt(40 * day));
  await accept.click();
  await ask.click();
  // Both pages show the full cab, and why the button did not work.
  await expect(meera.getByRole("heading", { name: "You’re all set!" })).toBeVisible();
  await expect(meera.getByText(noSeatForNow)).toBeVisible();
  await expect(accept).toBeDisabled();
  await expect(rohan.getByRole("heading", { name: "This cab is full" })).toBeVisible();
  await expect(rohan.getByText("This group just filled up.")).toBeVisible();

  await db.update(groups).set({ seats: 3 }).where(eq(groups.id, id));
  for (const page of [meera, rohan]) await page.clock.runFor(10_000);
  for (const button of [accept, ask]) await expect(button).toBeEnabled();
  await expect(meera.getByText(noSeatForNow)).toHaveCount(0);
  await expect(rohan.getByText("This group just filled up.")).toHaveCount(0);
});

test("the organiser of an open group does not read that they decide who joins", async ({ as }) => {
  const karthik = await as("Karthik");
  await karthik.goto(groupPath("demo-airport-evening"));
  await expect(karthik.getByText("Share it with others going the same way.")).toBeVisible();
  await expect(karthik.getByText("Requests to join")).toHaveCount(0);
});

test("once a group has closed without a request, its organiser is not told to wait for one", async ({ as }) => {
  const id = await meerasGroup(4);
  await leavesSoon(id);
  const meera = await as("Meera");
  await meera.goto(groupPath(id));
  await expect(meera.getByRole("heading", { name: "Nobody else joined this time" })).toBeVisible();
  await expect(meera.getByText("Requests to join")).toHaveCount(0);
});

test("whoever already has a ride for the trip does not read a price with them in it", async ({ as }) => {
  await joinGroup(person("Rohan").id, lateCab);
  const rohan = await as("Rohan");
  // Neither in the results nor on the page of a group.
  await openResults(rohan);
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
  await expect(row(rohan, "10:15 pm")).toContainText("About ₹1,200");
  await expect(row(rohan, "10:15 pm")).not.toContainText("Your share");
  // Nor when the ride is too far from the time of the search to count for it, but not from the group.
  await createGroup(person("Ananya").id, { ...tripAt(0), departsAt: fromIndianTime(dateIn(1), "14:00"), seats: 4, fare: 900 });
  await openResults(rohan, { departure: { date: dateIn(1), time: "07:00" } });
  await expect(row(rohan, "2:00 pm")).toContainText("About ₹900");
  await expect(rohan.getByText("You already have a ride for this trip.")).toHaveCount(0);
  await rohan.goto(groupPath("demo-airport-evening"));
  await expect(rohan.getByText("You already have a ride for this trip.")).toBeVisible();
  await expect(rohan.getByText("About ₹1,200", { exact: true })).toBeVisible();
  await expect(rohan.getByText(/with you|Join to see/)).toHaveCount(0);
});

test("a full cab has nothing to share any more, and its members are not counted twice", async ({ as }) => {
  const meera = await as("Meera");
  await meera.goto(groupPath("demo-yesvantpur-full"));
  await expect(meera.getByText("Estimate: ₹900 for the cab, split between 4.")).toBeVisible();
  await expect(meera.getByRole("link", { name: "Share on WhatsApp" })).toHaveCount(0);
});

test("while an answer is on its way, the button says what it is doing, and pressing it again does nothing", async ({ as }) => {
  const [rohan, meera] = [await as("Rohan"), await as("Meera")];
  const id = await meerasGroup(4);
  for (const page of [rohan, meera]) await page.goto(groupPath(id));
  for (const [page, button, says] of [
    [rohan, "Request to join", "Sending…"],
    [rohan, "Cancel request", "Cancelling…"],
    [rohan, "Request to join", "Sending…"],
    [meera, "Accept Rohan Mehta", "Accepting…"],
  ] as const) {
    let letGo = () => {};
    const isTime = new Promise<void>((resolve) => (letGo = resolve));
    const sent: string[] = [];
    await page.reload();
    await page.route(/\/(ask|withdraw|approve)$/, (route) => {
      sent.push(route.request().url());
      return isTime.then(() => route.continue());
    });
    await page.getByRole("button", { name: button }).click();
    const busy = page.getByRole("button", { name: /…$/ });
    await expect(busy).toHaveText(says);
    await expect(busy).toBeDisabled();
    for (let press = 0; press < 3; press++) await busy.click({ force: true });
    letGo();
    await expect(busy).toHaveCount(0);
    expect(sent, says).toHaveLength(1);
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("the form above the results belongs to them, also after someone changed it and went away without searching", async ({ as }) => {
  const priya = await as("Priya");
  await openResults(priya);
  await priya.getByText("Change", { exact: true }).click();
  await priya.getByLabel("Time").fill("22:00");
  await priya.getByRole("link", { name: "My trips" }).click();
  await expect(priya.getByRole("heading", { name: "My trips" })).toBeVisible();
  await priya.goBack();
  await expect(priya.getByText(/, 11:45\spm$/)).toBeVisible();
  await priya.getByText("Change", { exact: true }).click();
  await expect(priya.getByLabel("Time")).toHaveValue("23:45");
});

test.describe("the bell and the notifications", () => {
  /** News for Ananya about a group of Meera's, as many as wanted. */
  async function tell(count: number, createdAt = new Date()) {
    const news = { userId: person("Ananya").id, groupId: lateCab, kind: "new_member", personId: person("Rohan").id } as const;
    await db.insert(notifications).values(Array(count).fill({ ...news, createdAt }));
  }

  test("the number that people see at the bell goes up by itself, and up to nine it is exact", async ({ as }) => {
    const ananya = await as("Ananya");
    await ananya.clock.install();
    await ananya.goto("/profile");
    await expect(bell(ananya)).toHaveAccessibleName("Notifications");
    await tell(9);
    await ananya.clock.runFor(10_000);
    await expect(bell(ananya)).toHaveAccessibleName("Notifications, 9 new");
    await expect(bell(ananya)).toHaveText(/new9$/);
  });

  test("the bell is there on a small phone, and on a page that does not exist, too", async ({ as }) => {
    const ananya = await as("Ananya");
    await ananya.setViewportSize({ width: 360, height: 740 });
    for (const address of ["/profile", "/no-such-page"]) {
      await ananya.goto(address);
      await expect(bell(ananya)).toBeVisible();
    }
  });

  test("an open list shows by itself what is new, keeps the marks, and does not count it as new again", async ({ as }) => {
    const ananya = await as("Ananya");
    await ananya.clock.install();
    await tell(1);
    await ananya.goto(NOTIFICATIONS_PATH);
    await expect(ananya.getByText("New:")).toHaveCount(1);
    await tell(1);
    await ananya.clock.runFor(10_000);
    // Both are marked: the one from before, and the one that has just arrived.
    await expect(ananya.getByText("New:")).toHaveCount(2);
    await expect.poll(() => countUnread(person("Ananya").id)).toBe(0);
    await ananya.goto("/profile");
    await expect(ananya.getByRole("heading", { name: "Your profile" })).toBeVisible();
    await expect(bell(ananya)).toHaveAccessibleName("Notifications");
  });

  test("a notification says who did what in its title, and then which cab, and how long ago", async ({ as }) => {
    await tell(1, new Date(Date.now() - 5 * minute));
    const ananya = await as("Ananya");
    await ananya.goto(NOTIFICATIONS_PATH);
    await expect(ananya.getByRole("listitem")).toHaveText(/Rohan Mehta joined your cab.*Cab to Kempegowda International Airport.*5 minutes ago$/);
  });
});
