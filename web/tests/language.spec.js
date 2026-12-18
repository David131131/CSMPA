import { test, expect } from "@playwright/test";

test.use({ locale: "zh-CN" });

test("English is the default, Chinese stays selected across navigation, and English can be restored", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Schedule", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "切换为中文" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(
    page.getByRole("heading", { name: "赛程", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "切换导航菜单" }).click();
  await page.getByRole("link", { name: "Major 回顾" }).click();
  await page.getByRole("link", { name: "第二阶段" }).click();
  await expect(page.locator(".recap-match")).toHaveCount(33);
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByRole("link", { name: "Stage 2" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".recap-results")).toContainText("Historical backtest");
});

test("the five research pages expose localized headings, controls and methodology", async ({
  page,
}) => {
  for (const [view, heading] of [
    ["record", "历史预测"],
    ["teams", "Elo 历史"],
    ["model", "预测范围"],
    ["analysis", "比赛分析"],
    ["about", "关于 CSMPA"],
  ]) {
    await page.goto("?view=" + view + "&lang=zh-CN");
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }
});

test("language links still work when browser storage is unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("storage unavailable");
    };
  });
  await page.goto("./");
  await page.getByRole("button", { name: "切换为中文" }).click();
  await page.getByRole("link", { name: "Major 回顾" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page).toHaveURL(/lang=zh-CN/);
});

test("a Chinese match link keeps the match ID and language on mobile", async ({ page }) => {
  await page.route("**/data/upcoming.json", (route) => route.fulfill({ status: 404 }));
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("./?lang=zh-CN");
  await page.getByRole("link", { name: /查看 Spirit.*MOUZ 的比赛详情/ }).click();
  await expect(page).toHaveURL(/view=match&id=2401234&lang=zh-CN/);
  await expect(page.getByRole("heading", { name: /Spirit.*MOUZ/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "战队评分" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.reload();
  await expect(page.getByRole("heading", { name: "战队评分" })).toBeVisible();
  await page.getByRole("link", { name: "返回赛程" }).click();
  await expect(page.getByRole("heading", { name: "赛程", exact: true })).toBeVisible();
});
