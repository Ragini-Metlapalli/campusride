import type { Page } from "@playwright/test";

/** Someone who taps the same spot again and again, faster and slower, because nothing seems to happen. */
export async function tapImpatiently(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true });
  await button.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await button.boundingBox())!;
  // After the last one, there is time for what it could have done.
  for (const pause of [120, 700, 1_200, 500]) {
    await page.mouse.click(x + width / 2, y + height / 2);
    await page.waitForTimeout(pause);
  }
}

/**
 * Presses a button at the very moment when it is there, together with a text, if one is given. That is what the second
 * tap of someone impatient does. A click of Playwright itself can come half a second later, when it counts again.
 */
export async function pressAsSoonAs(page: Page, name: string, text = "") {
  await page.evaluate(
    ([name, text]) => {
      new MutationObserver((_, observer) => {
        const button = [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === name);
        if (!button || !document.body.innerText.includes(text)) return;
        observer.disconnect();
        button.click();
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    },
    [name, text] as const,
  );
}
