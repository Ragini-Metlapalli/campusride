import { test as base, type Page } from "@playwright/test";
import { savedSession } from "./people";
import { answerSearches, showEmptyMap } from "./places";

/** "as" opens the site as another student, in a browser of their own, as if on another device. */
export const test = base.extend<{ as: (name?: string) => Promise<Page> }>({
  as: async ({ browser }, runTest) => {
    const pages: Page[] = [];
    await runTest(async (name) => {
      const context = await browser.newContext(name ? { storageState: savedSession(name) } : {});
      // WhatsApp, the map service, and the place search are not part of these tests.
      await context.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
      const page = await context.newPage();
      await showEmptyMap(page);
      await answerSearches(page, () => []);
      pages.push(page);
      return page;
    });
    for (const page of pages) await page.context().close();
  },
});
