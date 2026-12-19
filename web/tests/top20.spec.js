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

test("both routes publish the same 20 ordered, normalized entries without scripting", async ({ browser, baseURL, request }) => {
  const sitemap = await (await request.get("./sitemap.xml")).text();
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, reducedMotion: "reduce" });
  const page = await context.newPage();
  const top = players.slice(0, 20);
  const min = Math.min(...top.map(p => p.form)), max = Math.max(...top.map(p => p.form));
  for (const path of ["top20/", "zh/top20/"]) {
    expect(sitemap).toContain("<loc>https://csmpa.cn/" + path + "</loc>");
    await page.goto("./" + path);
    const lists = page.getByRole("list");
    await expect(lists).toHaveCount(3);
    for (const [i, size] of [3, 7, 10].entries()) {
      await expect(lists.nth(i).getByRole("listitem")).toHaveCount(size);
      await expect(lists.nth(i)).toHaveAttribute("start", ["1", "4", "11"][i]);
    }
    const rows = page.getByRole("listitem");
    await expect(rows.locator(".identity strong")).toHaveText(top.map(p => p.name));
    await expect(rows.locator(".identity span")).toHaveText(top.map(p => p.team));
    await expect(rows.locator(".index b")).toHaveText(top.map(p => p.form.toFixed(3)));
    await expect(rows.locator(".award-mvp b")).toHaveText(top.map(p => String(p.mvp.length)));
    await expect(rows.locator(".award-evp b")).toHaveText(top.map(p => String(p.evp.length)));
    await expect(rows.locator(".is-zero b")).toHaveText(top.flatMap(p =>
      [p.mvp, p.evp].filter(awards => !awards.length).map(() => "0")));
    const bars = await rows.locator(".index-track > span").evaluateAll(nodes =>
      nodes.map(n => parseFloat(n.style.width)));
    expect(bars).toHaveLength(20);
    bars.forEach((value, i) => expect(value).toBeCloseTo((top[i].form - min) * 100 / (max - min), 2));
    await expect(rows.first().locator(".sr")).toHaveText(path.startsWith("zh") ? "第 1 名" : "Rank 1");
    await expect(page.locator(".annual select, .annual button, .annual dialog, .annual svg")).toHaveCount(0);
  }
  await context.close();
});

test("podium is centered, bilingual and explains the ordering by keyboard", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("navigation").getByRole("link", { name: "Top 20", exact:true }).click();
  await expect(page).toHaveURL(/\/top20\/$/);
  const cards = page.locator(".podium li");
  await expect(cards).toHaveCount(3);
  await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  await expect(cards.locator(".autograph")).toHaveCount(3);
  await expect(page.locator(".team-mark")).toHaveCount(20);
  const [first, second, third] = await cards.evaluateAll(els => els.map(el => [el.offsetLeft, el.offsetWidth]));
  expect(first[0]).toBeGreaterThan(second[0]);
  expect(first[0]).toBeLessThan(third[0]);
  expect(first[1]).toBeGreaterThan(Math.max(second[1], third[1]));
  const method = page.locator("#method");
  await method.locator("summary").press("Enter");
  await expect(method).toHaveAttribute("open", "");
  await expect(method).toContainText("Major main events carry the most weight");
  await expect(method).toContainText(/sh1ro and flameZ each earned 5 EVPs/);
  await expect(page.locator(".awards-intro > p")).toContainText("top-five teams");
  await page.getByRole("button", { name: "切换为中文" }).click();
  await expect(page).toHaveURL(/\/zh\/top20\/$/);
  await expect(page.locator(".awards-intro > p")).toContainText("Form Index 只是其中一项");
  await expect(method.locator("summary")).toContainText("排名怎么算");
  await method.locator("summary").press("Space");
  await expect(method.locator("div")).toBeVisible();
  await expect(method).toContainText("Major 正赛权重最高");
  await expect(method).toContainText("sh1ro 和 flameZ 都获得了 5 次 EVP");
});

test("mobile podium stacks first place and suppresses motion in both languages", async ({ page }) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  for (const path of ["top20/", "zh/top20/"]) {
    await page.goto("./" + path);
    await page.evaluate(() => document.fonts.ready);
    await page.locator("#method summary").click();
    for (const width of [320, 390, 740]) {
      await page.setViewportSize({width, height:800});
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        podium: [...document.querySelectorAll(".podium li")].map(el => el.getBoundingClientRect().toJSON()),
        animations: document.querySelector(".annual").getAnimations({subtree:true}).length,
      }));
      const [first, second, third] = layout.podium;
      expect(first.bottom).toBeLessThan(second.top);
      expect(second.top).toBeCloseTo(third.top);
      expect(first.width).toBeGreaterThan(second.width + third.width);
      expect(layout.width).toBe(width);
      expect(layout.animations).toBe(0);
    }
  }
});
