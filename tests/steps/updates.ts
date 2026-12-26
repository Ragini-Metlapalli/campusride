import type { Page } from "@playwright/test";

/**
 * Moves the clock of a page on to its next update, and waits until the new content is there. "path" is where the page
 * loads it from. The clock has to be installed before.
 */
export async function nextUpdate(page: Page, path: string) {
  // Next.js also loads pages in advance, for links that are in view. Those are not the update.
  const answer = page.waitForResponse(
    (response) => response.url().includes(`${path}?`) && !response.request().headers()["next-router-prefetch"],
  );
  await page.clock.runFor(10_000);
  await answer;
  await page.waitForTimeout(500);
}
