import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const DRAFT = ".cal-mirror, .cal-highlight";

async function drag(page: Page, column: number, from: number, to: number): Promise<void> {
  const box = await page.locator("[data-view] [role=columnheader]").nth(column).boundingBox();
  const x = (box?.x ?? 100) + 60;
  await page.mouse.move(x, from);
  await page.mouse.down();
  await page.mouse.move(x, to, { steps: 5 });
  await page.mouse.up();
  await page.getByRole("dialog", { name: "New event" }).waitFor();
}

async function drafts(page: Page): Promise<number> {
  return page.locator("[data-view]").locator(DRAFT).count();
}

async function draftTop(page: Page): Promise<number> {
  const box = await page.locator("[data-view] .cal-highlight").first().boundingBox();
  return Math.round(box?.y ?? -1);
}

test.describe("a selected interval stays drawn", () => {
  test("Esc closes the popover and keeps the block, a second Esc clears it", async ({ app: page }) => {
    await page.goto("week/2026/11/11");
    await page.getByRole("banner").waitFor();
    await drag(page, 1, 400, 480);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await drafts(page)).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect.poll(() => drafts(page)).toBe(0);
  });

  test("a click on another cell clears it", async ({ app: page }) => {
    await page.goto("week/2026/11/11");
    await page.getByRole("banner").waitFor();
    await drag(page, 1, 400, 480);
    const first = await draftTop(page);
    await page.keyboard.press("Escape");
    const column = await page.locator("[data-view] [role=columnheader]").nth(3).boundingBox();
    await page.mouse.click((column?.x ?? 100) + 60, 600);
    await page.getByRole("dialog", { name: "New event" }).waitFor();
    await expect.poll(() => draftTop(page)).not.toBe(first);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect.poll(() => drafts(page)).toBe(0);
  });

  test("a click on the kept block reopens quick create with the same time", async ({ app: page }) => {
    await page.goto("week/2026/11/11");
    await page.getByRole("banner").waitFor();
    await drag(page, 1, 400, 480);
    const when = await page.getByRole("dialog", { name: "New event" }).locator("p").first().innerText();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const box = await page.locator("[data-view] .cal-highlight").first().boundingBox();
    await page.mouse.click((box?.x ?? 0) + 20, (box?.y ?? 0) + 20);
    const dialog = page.getByRole("dialog", { name: "New event" });
    await dialog.waitFor();
    expect(await dialog.locator("p").first().innerText()).toBe(when);
    expect(await drafts(page)).toBeGreaterThan(0);
  });

  test("saving gives the block way to the event", async ({ app: page }) => {
    await page.route("**/almanac-api/api/events", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "e99",
          eventId: 99,
          seriesId: null,
          originalStart: null,
          calendarId: 1,
          title: "Untitled",
          location: "",
          notes: "",
          allDay: false,
          start: "2026-11-10T08:00:00Z",
          end: "2026-11-10T09:00:00Z",
          repeat: null,
          reminderMinutes: null,
        }),
      }),
    );
    await page.goto("week/2026/11/11");
    await page.getByRole("banner").waitFor();
    await drag(page, 1, 400, 480);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => drafts(page)).toBe(0);
  });

  test("the month grid keeps its draft too", async ({ app: page }) => {
    await page.goto("month/2026/11/11");
    await page.getByRole("banner").waitFor();
    const grid = await page.locator("[data-view]").boundingBox();
    const x = (grid?.x ?? 0) + (grid?.width ?? 0) * 0.3;
    const y = (grid?.y ?? 0) + (grid?.height ?? 0) * 0.85;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (grid?.width ?? 0) * 0.25, y, { steps: 5 });
    await page.mouse.up();
    await page.getByRole("dialog", { name: "New event" }).waitFor();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await drafts(page)).toBeGreaterThan(0);
  });
});
