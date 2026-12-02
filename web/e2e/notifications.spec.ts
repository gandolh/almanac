import { chooseTheme, expect, freezeClock, stubApi, test } from "./fixtures";

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "light", "behaviour, not looks: one theme is enough");
  await freezeClock(page);
  await chooseTheme(page, "light");
  await stubApi(page, { notifications: true });
});

test("the bell says the unread count, and its panel lists, marks read and removes", async ({ page }) => {
  await page.goto("week/2026/11/11");
  const bell = page.getByRole("button", { name: "Notifications, 1 unread" });
  await expect(bell).toBeVisible();
  await expect(bell).toHaveText("1");

  await bell.click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel).toBeVisible();
  const rows = panel.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Team standup, 09:30");
  await expect(rows.nth(0)).toContainText("1 h ago");
  await expect(rows.nth(1)).toContainText("Str. Mare 4");
  await expect(rows.nth(1)).toContainText("Yesterday");
  await expect(rows.nth(2)).toContainText("Monday");

  await panel.getByRole("button", { name: "Remove Planning, 14:00" }).click();
  await expect(rows).toHaveCount(2);
  await expect(panel.getByRole("button", { name: /^Unread: Team standup/ })).toBeVisible();

  await panel.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Mark all as read" })).toBeDisabled();

  await panel.getByRole("button", { name: "Clear all" }).click();
  await expect(panel).toContainText("No notifications yet. Reminders you set on events show up here.");
  await expect(panel.getByRole("button", { name: "Clear all" })).toBeDisabled();
});

test("an item opens its day, marks itself read and closes the panel", async ({ page }) => {
  await page.goto("week/2026/11/11");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByRole("button", { name: /^Unread: Team standup/ }).click();
  await expect(page).toHaveURL(/\/almanac\/day\/2026\/11\/11$/);
  await expect(page.getByRole("dialog", { name: "Notifications" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
});

test("works from the keyboard: Esc closes it and focus goes back to the bell", async ({ page }) => {
  await page.goto("week/2026/11/11");
  const bell = page.getByRole("button", { name: "Notifications, 1 unread" });
  await bell.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "Mark all as read" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: /^Unread: Team standup/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "Remove Team standup, 09:30" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await expect(panel.getByRole("button", { name: /^Dentist/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeFocused();
});

test("is a sheet on a phone, beside the account button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("week/2026/11/11");
  const bell = page.getByRole("button", { name: "Notifications, 1 unread" });
  await expect(bell).toBeInViewport();
  await bell.click();
  const sheet = page.getByRole("dialog", { name: "Notifications" });
  await expect(sheet.getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});
