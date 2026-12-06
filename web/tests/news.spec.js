import { expect, test } from "@playwright/test";

test("Steam news uses localized titles and falls back to the English original", async ({ page, request }) => {
  const feed = await (await request.get("steam-news.json")).json();
  const translated = feed.items.find((item) => item.titles["zh-CN"]);
  const englishOnly = feed.items.find((item) => !item.titles["zh-CN"]);

  await page.goto("./");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "News", exact: true }).click();
  await expect(page).toHaveURL(/\/news\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CS2 News");
  await expect(page.locator(`.news-feed h2 > a[href*="/${translated.id}?l=english"], .news-feed h3 > a[href*="/${translated.id}?l=english"]`)).toHaveText(translated.titles.en);

  await page.getByRole("button", { name: "切换为中文" }).click();
  await expect(page).toHaveURL(/\/zh\/news\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CS2 新闻");
  await expect(page.locator(`.news-feed h2 > a[href*="/${translated.id}?l=schinese"], .news-feed h3 > a[href*="/${translated.id}?l=schinese"]`)).toHaveText(translated.titles["zh-CN"]);

  const fallback = page.locator("article").filter({ has: page.locator(`a[href*="/${englishOnly.id}?l=english"]`) });
  await expect(fallback.getByText("英文原文")).toBeVisible();
  await expect(fallback.locator('a[lang="en"]').first()).toHaveText(englishOnly.titles.en);
});
