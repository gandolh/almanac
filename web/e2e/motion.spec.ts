import { expect, SCREENS, stubApi, test } from "./fixtures";
import { OPEN } from "./helpers";

test.use({ reducedMotion: "reduce" });

async function running(page: import("@playwright/test").Page): Promise<string[]> {
  await page.waitForTimeout(1200);
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) => {
        if (animation.playState !== "running") return false;
        const timing = animation.effect?.getComputedTiming();
        return timing?.iterations === Infinity || Number(timing?.duration ?? 0) > 1;
      })
      .map(
        (animation) =>
          `${animation.constructor.name} ${(animation as CSSAnimation).animationName ?? (animation as CSSTransition).transitionProperty}`,
      ),
  );
}

async function longerThanAMillisecond(page: import("@playwright/test").Page): Promise<string[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) => {
        const timing = animation.effect?.getComputedTiming();
        return Number(timing?.duration ?? 0) > 1 || Number(timing?.delay ?? 0) > 0;
      })
      .map(
        (animation) =>
          `${animation.constructor.name} ${(animation as CSSAnimation).animationName ?? (animation as CSSTransition).transitionProperty}`,
      ),
  );
}

test.describe("with reduced motion nothing keeps moving", () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ app: page }) => {
      await page.goto(screen.path);
      await page.getByRole("banner").waitFor();
      expect(await running(page)).toEqual([]);
    });
  }

  test("the sign-in screen", async ({ page }) => {
    await stubApi(page, { signedOut: true });
    await page.goto("login");
    await page.getByRole("heading", { name: "Almanac" }).waitFor();
    expect(await running(page)).toEqual([]);
  });

  test("the details, the form, the menu and the drawer", async ({ app: page }) => {
    await page.goto("week/2026/11/11");
    await OPEN.details(page);
    expect(await running(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await OPEN.form(page);
    expect(await running(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await OPEN.account(page);
    expect(await running(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    await OPEN.drawer(page);
    expect(await running(page)).toEqual([]);
  });

  test("the sidebar column, a popover, a menu and a range change", async ({ app: page }) => {
    await page.goto("week/2026/11/11");
    await page
      .locator("[data-view]")
      .getByRole("button", { name: /Design review/ })
      .first()
      .waitFor();
    const menuButton = page.getByRole("button", { name: "Main menu" });
    await menuButton.click();
    expect(await longerThanAMillisecond(page)).toEqual([]);
    await expect(page.getByRole("complementary", { name: "Calendars" })).toHaveCount(0);
    await menuButton.click();
    expect(await longerThanAMillisecond(page)).toEqual([]);
    await expect(page.getByRole("complementary", { name: "Calendars" })).toBeVisible();
    await OPEN.details(page);
    expect(await longerThanAMillisecond(page)).toEqual([]);
    await page.keyboard.press("Escape");
    expect(await longerThanAMillisecond(page)).toEqual([]);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await OPEN.account(page);
    expect(await longerThanAMillisecond(page)).toEqual([]);
    await page.keyboard.press("Escape");
    expect(await longerThanAMillisecond(page)).toEqual([]);
    await page.getByRole("button", { name: "Next" }).first().click();
    expect(await longerThanAMillisecond(page)).toEqual([]);
  });
});
