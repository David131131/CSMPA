import { test, expect } from "@playwright/test";

const matchId = 2400784;
const first = { id: 10394, nick: "HeavyGod", side: "team1", kills: 40, deaths: 39, adr: 85.4,
  kast: 75.9, swing: 2.53, rating: 1.32, rating_version: "3.0" };
const second = { id: 21167, nick: "donk", side: "team2", kills: 38, deaths: 38, adr: 82.7,
  kast: 81.5, swing: -0.76, rating: 1.05, rating_version: "3.0" };
const card = {
  match: {
    match_id: matchId, start_time: "2026-12-05T11:25:00Z", status: "finished", score: "2-0",
    event: { id: 8302, name: "PGL Major Singapore 2026", is_major: true },
    team1: { id: 5995, name: "G2" }, team2: { id: 7020, name: "Spirit" }, winner: "team1",
  },
  maps: [{ order: 1, name: "Nuke", rounds: [16, 14], picked_by: 7020 }],
  stats: {
    0: [first, second],
    1: [{ ...first, kills: 21, deaths: 19, rating: 1.55 }, { ...second, rating: 1.00 }],
  },
};

test("a completed match exposes maps, player stats and opponent ratings on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 850 });
  await page.route("**/data/upcoming.json", route => route.fulfill({ json: { matches: [], schedule: [] } }));
  await page.route("**/data/history.json", route => route.fulfill({ json: { matches: [] } }));
  await page.route("**/data/scorecards/m96031.json", route => route.fulfill({ json: { [matchId]: card } }));
  await page.route(`**/data/scorecards/players/${first.id}.json`, route => route.fulfill({
    json: { id: first.id, nick: first.nick, matches: [
      { ...first, id: 2402000, date: "2026-12-07T09:00:00Z", opponent: "Future opponent", team: "G2", rating: 4 },
      { ...first, id: matchId, date: card.match.start_time, opponent: "Spirit", team: "G2" },
      { ...first, id: 2400760, date: "2026-12-02T10:10:00Z", opponent: "Vitality", team: "G2", rating: 1.12 },
      { ...first, id: 2400740, date: "2026-11-29T00:00:00Z", opponent: "Legacy", team: "G2", rating: 1.65, rating_version: "2.0" },
    ] },
  }));
  await page.goto("./?view=match&id=" + matchId + "&lang=zh-CN");
  await expect(page.getByRole("heading", { name: "地图比分" })).toBeVisible();
  await expect(page.locator(".played-maps tbody tr")).toContainText("16");
  await page.locator(".played-maps").getByRole("link", { name: "查看选手数据" }).click();
  await expect(page.locator("#stats-scope")).toHaveValue("1");
  await expect(page.getByRole("table", { name: "G2 选手统计" })).toContainText("1.55");
  await expect(page.locator(".duel-rating")).toContainText("HeavyGod 领先 0.55");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  await page.getByRole("link", { name: "HeavyGod" }).click();
  await expect(page.getByRole("heading", { name: "HeavyGod" })).toBeVisible();
  await expect(page.locator(".player-stat-cards")).toContainText("1.32");
  await expect(page.locator(".player-stat-cards")).toContainText("此前平均（1 场）");
  await expect(page.locator(".player-stat-cards")).toContainText("+0.20");
  await expect(page.getByRole("heading", { name: "本场逐图表现" })).toBeVisible();
  await expect(page.getByText("Future opponent")).toHaveCount(0);
  await expect(page.locator(".player-history")).toContainText("HLTV Rating 2.0");
  await page.getByRole("link", { name: "返回比赛详情" }).click();
  await expect(page.getByRole("heading", { name: "G2 对阵 Spirit" })).toBeVisible();
});
