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

const MANY = Array.from({ length: 30 }, (_, n) => ({
  id: 30 - n,
  kind: "reminder",
  title: `Reminder ${30 - n}, 09:30`,
  body: "Room 2",
  url: "/almanac/day/2026/11/11",
  createdAt: new Date(Date.parse("2026-11-11T08:00:00Z") - n * 3_600_000).toISOString(),
  read: n > 0,
}));

test("a long list scrolls inside the panel, under a header that stays", async ({ page }) => {
  await page.route("**/almanac-api/api/notifications", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: MANY, unread: 1 }) }),
  );
  await page.goto("week/2026/11/11");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel.getByRole("listitem")).toHaveCount(30);
  const box = await panel.boundingBox();
  expect(box?.height ?? 0).toBeLessThanOrEqual(800 * 0.7 + 1);
  expect(box?.width).toBe(360);
  const list = panel.getByRole("list");
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect(panel.getByRole("listitem").last()).toBeInViewport();
  await expect(panel.getByRole("button", { name: "Mark all as read" })).toBeInViewport();
});

test("a long list reaches its last row in the phone's sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/almanac-api/api/notifications", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: MANY, unread: 1 }) }),
  );
  await page.goto("week/2026/11/11");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  const last = page.getByRole("dialog", { name: "Notifications" }).getByRole("listitem").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

test("a click elsewhere closes it and leaves focus where the click put it", async ({ page }) => {
  await page.goto("week/2026/11/11");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  const next = page.getByRole("button", { name: "Next week" });
  await next.click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toHaveCount(0);
  await expect(next).toBeFocused();
});
