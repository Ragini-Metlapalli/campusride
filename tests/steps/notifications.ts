import { expect, type Page } from "@playwright/test";

export const bell = (page: Page) => page.getByRole("link", { name: /^Notifications/ });

/** Opens the notifications for a moment, and comes back. */
export async function lookAtNotifications(page: Page) {
  await bell(page).click();
  await expect(page.getByRole("heading", { level: 1, name: /^(Notifications|No notifications yet)$/ })).toBeVisible();
  await page.goBack();
}
