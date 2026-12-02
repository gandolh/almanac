import type { Locator, Page } from "@playwright/test";
import { freezeClock, chooseTheme, stubApi, test, type StubOptions } from "./fixtures";
import { OPEN } from "./helpers";

const DIR = process.env.SHOTS_DIR;

const WIDTHS = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const;

interface Shot {
  name: string;
  path: string;
  options?: StubOptions;
  signedOut?: boolean;
  steps?: (page: Page, phone: boolean) => Promise<void>;
}

const SHOTS: Shot[] = [
  { name: "week", path: "week/2026/11/11" },
  {
    name: "week-scrolled",
    path: "week/2026/11/11",
    steps: async (page, phone) => {
      if (!phone) return;
      await page.locator("main").evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    },
  },
  { name: "event-details", path: "week/2026/11/11", steps: async (page) => OPEN.details(page) },
  { name: "event-form", path: "week/2026/11/11", steps: async (page) => editForm(page) },
  { name: "week-empty", path: "week/2026/11/11", options: { empty: true } },
  { name: "week-loading", path: "week/2026/11/11", options: { slow: true } },
  { name: "week-error", path: "week/2026/11/11", options: { calendarsFail: true } },
  { name: "sign-in", path: "login", signedOut: true },
  { name: "day", path: "day/2026/11/11" },
  { name: "month", path: "month/2026/11/11" },
  { name: "year", path: "year/2026/11/11" },
  {
    name: "year-day",
    path: "year/2026/11/11",
    steps: async (page) => {
      await page.getByRole("button", { name: "Wednesday, 11 November 2026, has events" }).first().click();
      await page.getByRole("dialog").waitFor();
    },
  },
  { name: "search-results", path: "search?q=team" },
  { name: "search-empty", path: "search?q=zzz" },
  {
    name: "quick-create",
    path: "day/2026/11/11",
    steps: async (page) => {
      const column = await page.locator("[data-view] [role=columnheader]").first().boundingBox();
      await page.mouse.click((column?.x ?? 100) + 120, 560);
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "repeat-picker",
    path: "week/2026/11/11",
    steps: async (page) => {
      await OPEN.form(page);
      await page.getByRole("combobox", { name: "Repeat" }).selectOption({ index: 2 });
    },
  },
  {
    name: "time-field",
    path: "week/2026/11/11",
    steps: async (page) => {
      await OPEN.form(page);
      await page.getByRole("combobox", { name: "Start time" }).click();
    },
  },
  {
    name: "scope-dialog",
    path: "week/2026/11/11",
    steps: async (page) => {
      await page
        .getByRole("button", { name: /Team standup/ })
        .first()
        .click();
      await page.getByRole("button", { name: "Delete event" }).click();
      await page.getByRole("dialog", { name: "Delete recurring event" }).waitFor();
    },
  },
  {
    name: "calendar-menu",
    path: "week/2026/11/11",
    steps: async (page, phone) => {
      if (phone) await OPEN.drawer(page);
      await optionsOfWork(page);
      await page.getByRole("menu").waitFor();
    },
  },
  {
    name: "calendar-palette",
    path: "week/2026/11/11",
    steps: async (page, phone) => {
      if (phone) await OPEN.drawer(page);
      await optionsOfWork(page);
      await page.getByRole("menuitem", { name: /^Colour/ }).click();
      await page.getByRole("dialog", { name: "Colour of Work" }).waitFor();
    },
  },
  {
    name: "calendar-delete",
    path: "week/2026/11/11",
    steps: async (page, phone) => {
      if (phone) await OPEN.drawer(page);
      await optionsOfWork(page);
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByRole("alertdialog").waitFor();
    },
  },
  { name: "account-menu", path: "week/2026/11/11", steps: async (page) => OPEN.account(page) },
  { name: "settings", path: "settings" },
  {
    name: "settings-lower",
    path: "settings",
    steps: async (page) => {
      await page.locator("main").evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    },
  },
  {
    name: "time-zone",
    path: "settings",
    steps: async (page) => {
      await page.getByRole("region", { name: "Time zone" }).getByRole("button", { name: "Change" }).click();
      await page.getByRole("dialog", { name: "Time zone" }).waitFor();
    },
  },
  {
    name: "import",
    path: "settings",
    steps: async (page) => {
      await chooseImportFile(page);
    },
  },
  {
    name: "import-review",
    path: "settings",
    steps: async (page) => {
      const card = await chooseImportFile(page);
      await card.getByRole("button", { name: "Review" }).click();
      await card.getByRole("button", { name: "Import 19 events" }).waitFor();
      await card.evaluate((el) => el.scrollIntoView({ block: "start" }));
    },
  },
  {
    name: "google-link-card",
    path: "settings",
    options: { linked: true },
    steps: async (page) => {
      const card = page.getByRole("region", { name: "Google Calendar" });
      await card.getByText("Holidays in Romania").waitFor();
      await card.evaluate((el) => el.scrollIntoView({ block: "start" }));
    },
  },
  {
    name: "google-link-week",
    path: "week/2026/11/11",
    options: { linked: true },
    steps: async (page, phone) => {
      await page
        .locator("[data-view]")
        .getByRole("button", { name: /Bridge day/ })
        .first()
        .waitFor();
      if (phone) await OPEN.drawer(page);
    },
  },
  {
    name: "google-link-details",
    path: "week/2026/11/11",
    options: { linked: true },
    steps: async (page) => {
      await page
        .locator("[data-view]")
        .getByRole("button", { name: /Choir rehearsal/ })
        .first()
        .click();
      await page.getByRole("dialog").waitFor();
    },
  },
  { name: "notifications-bell", path: "week/2026/11/11", options: { notifications: true } },
  {
    name: "notifications-panel",
    path: "week/2026/11/11",
    options: { notifications: true },
    steps: async (page) => openNotifications(page),
  },
  { name: "notifications-empty", path: "week/2026/11/11", steps: async (page) => openNotifications(page) },
  {
    name: "drawer",
    path: "week/2026/11/11",
    steps: async (page, phone) => {
      if (!phone) await page.setViewportSize({ width: 1024, height: 768 });
      await OPEN.drawer(page);
    },
  },
  {
    name: "toast",
    path: "week/2026/11/11",
    steps: async (page) => {
      await page.getByRole("button", { name: /Read/ }).first().click();
      await page.getByRole("button", { name: "Delete event" }).click();
      await page.getByText("Event deleted").waitFor();
    },
  },
];

const IMPORT_FILE = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Family",
  "BEGIN:VEVENT",
  "UID:shot-1",
  "SUMMARY:Book club",
  "DTSTART;VALUE=DATE:20261106",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

async function chooseImportFile(page: Page): Promise<Locator> {
  const card = page.getByRole("region", { name: "Import" });
  await card.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await card.getByLabel("Calendar file").setInputFiles({
    name: "family.ics",
    mimeType: "text/calendar",
    buffer: Buffer.from(IMPORT_FILE),
  });
  await card.getByText("It will be called Family.").waitFor();
  return card;
}

async function openNotifications(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await page.getByRole("dialog", { name: "Notifications" }).waitFor();
}

async function optionsOfWork(page: Page): Promise<void> {
  await page.getByRole("checkbox", { name: "Work" }).focus();
  await page.getByRole("button", { name: "Options for Work" }).click();
}

async function editForm(page: Page): Promise<void> {
  await OPEN.details(page);
  await page.getByRole("button", { name: "Edit event" }).click();
  await page.getByRole("dialog", { name: "Edit event" }).waitFor();
}

test.skip(!DIR, "set SHOTS_DIR to write the captures");

for (const { width, height } of WIDTHS) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height } });
    for (const shot of SHOTS) {
      test(shot.name, async ({ page }, testInfo) => {
        const theme = String(testInfo.project.metadata.theme);
        test.skip(theme === "system", "light and dark only");
        await freezeClock(page);
        await chooseTheme(page, theme);
        await stubApi(page, { ...shot.options, signedOut: shot.signedOut });
        await page.goto(shot.path);
        if (shot.signedOut) await page.getByRole("heading", { name: "Almanac" }).waitFor();
        else if (!shot.options?.slow) await page.getByRole("banner").waitFor();
        await page.waitForTimeout(900);
        await shot.steps?.(page, width < 768);
        await page.waitForTimeout(500);
        const shown = page.viewportSize()?.width ?? width;
        await page.screenshot({ path: `${DIR}/${shot.name}-${theme}-${shown}.png` });
      });
    }
  });
}
