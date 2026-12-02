import { expect, stubApi, test } from "./fixtures";
import { OPEN } from "./helpers";

const ORDER = [
  "Account",
  "Time zone",
  "Appearance",
  "Phone notifications",
  "Calendar feed",
  "Import",
  "Google Calendar",
];

test("the avatar menu holds the username, Settings and Sign out, and Settings opens the page", async ({
  app: page,
}) => {
  await page.goto("week/2026/11/11");
  await OPEN.account(page);
  const menu = page.getByRole("menu");
  await expect(menu).toContainText("tess");
  await expect(menu.getByRole("menuitem")).toHaveText(["Settings", "Sign out"]);
  await menu.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/almanac\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(ORDER);
  await expect(page.getByRole("searchbox").or(page.getByRole("button", { name: "Search" }))).toHaveCount(0);
});

test("a reload stays on the page, and the back control returns to the last view", async ({ app: page }) => {
  await page.goto("week/2026/11/11");
  await OPEN.settings(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Account", level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/\/almanac\/settings$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/almanac\/week\/2026\/11\/11$/);
  await page.goForward();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/almanac\/week\/2026\/11\/11$/);
});

test("the zone card opens the zone list in a dialog", async ({ app: page }) => {
  await page.goto("settings");
  const card = page.getByRole("region", { name: "Time zone" });
  await expect(card).toContainText("Bucharest");
  await card.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("dialog", { name: "Time zone" })).toBeVisible();
});

test("the Google Calendar card follows Import, and lists the linked calendars", async ({ app: page }) => {
  await stubApi(page, { linked: true });
  await page.goto("settings");
  const card = page.getByRole("region", { name: "Google Calendar" });
  await expect(card.getByLabel("Secret address").first()).toBeVisible();
  await expect(card.getByText("Holidays in Romania")).toBeVisible();
  await expect(card.getByRole("button", { name: "Replace address" })).toHaveCount(1);
  await expect(card.getByRole("button", { name: "Sync now" })).toHaveCount(2);
});
