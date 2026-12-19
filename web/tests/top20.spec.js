import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const read = async name => JSON.parse(await readFile(new URL("../top20/" + name + ".json", import.meta.url), "utf8"));
const {players, events} = await read("forecast");
const awards = await read("awards");

test("the frozen player forecast has distinct entrants and traceable awards", () => {
  expect(players).toHaveLength(25);
  expect(new Set(players.map(p => p.id)).size).toBe(25);
  for (const p of players) {
    expect(p.maps).toBeGreaterThanOrEqual(35);
    expect(p.splits).toHaveLength(4);
    expect(p.splits[0].maps).toBeLessThanOrEqual(p.splits[1].maps);
    expect(p.quarters).toHaveLength(4);
    expect(p.form).toBeGreaterThan(0);
    for (const id of p.mvp) expect(awards[id].mvp).toBe(p.name);
    for (const id of p.evp) expect(awards[id].evp).toContain(p.name);
    for (const id of [...p.mvp,...p.evp]) {
      expect(events[id].url).toBe(awards[id].url);
      expect(events[id].url.startsWith("https://www.hltv.org/events/" + id + "/")).toBe(true);
    }
  }
});

test("Top 20 is linked, indexed and sortable without renumbering predictions", async ({page, request}) => {
  const sitemap = await (await request.get("./sitemap.xml")).text();
  for (const path of ["top20/", "zh/top20/"]) {
    expect(sitemap).toContain("<loc>https://csmpa.cn/" + path + "</loc>");
    const html = await (await request.get("./" + path)).text();
    expect(html).toContain("CSMPA Form Index");
    expect(html).toContain(players[19].name);
  }
  await page.goto("./");
  await page.getByRole("navigation").getByRole("link", { name: "Top 20", exact:true }).click();
  await expect(page).toHaveURL(/\/top20\/$/);
  const rows = page.locator(".annual-player");
  await expect(rows).toHaveCount(20);
  await expect(page.locator("#main")).not.toContainText(/rating/i);
  await expect(page.locator(".annual-card img")).toHaveCount(3);
  await expect.poll(() => page.locator(".annual-card img").evaluateAll(images => images.every(img => img.naturalWidth > 0))).toBeTruthy();
  await page.getByRole("combobox").selectOption("mvp");
  await expect(rows.nth(2)).toHaveAttribute("data-rank", "4");
  await page.getByRole("button", {name:"Next five"}).click();
  await expect(rows).toHaveCount(5);
  await page.locator(".annual-card").first().click();
  await expect(rows).toHaveCount(20);
  await expect(page.locator("details[open]")).toContainText("ZywOo");
  await expect(page.locator("details[open] .annual-profile li")).toHaveCount(13);
  await page.getByRole("link", {name:"Methodology"}).click();
  await expect(page.locator("#method[open]")).toContainText("Both years informed tuning");
});

test("Chinese mobile standings use the selected metric and retain player links", async ({page}) => {
  await page.setViewportSize({width:320, height:720});
  await page.goto("./zh/top20/");
  await expect(page.getByRole("heading", {name:"预测排名"})).toBeVisible();
  await page.getByRole("combobox").selectOption("top5");
  await expect(page.locator(".annual-columns .annual-top5")).toBeVisible();
  await page.getByRole("button", {name:"候补 5 人"}).click();
  await page.locator(".annual-player summary").first().click();
  const id = await page.locator(".annual-player[open]").getAttribute("id");
  await expect(page.locator(".annual-player[open]")).toContainText("赛事奖项");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", {name:"Switch to English"}).click();
  await expect(page.locator(".annual-player[open]")).toHaveAttribute("id", id);
  await expect(page.locator(".annual-player[open]")).toContainText("Event awards");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
