import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { playoffModel, playoffResults } from "../pickem/knockout.js";

const board = JSON.parse(await readFile(new URL("../pickem/playoffs.json", import.meta.url), "utf8"));

test("all eight teams have normalized championship chances from the published knockout bracket", () => {
  const model = playoffModel(board);
  expect(board.matches.map(({ bo }) => bo)).toEqual([3, 3, 3, 3, 3, 3, 5]);
  expect(board.probabilities).toHaveLength(28);
  expect(model.titles.size).toBe(8);
  expect([...model.titles.values()].reduce((a, b) => a + b)).toBeCloseTo(1);
  expect(model.normalize(model.recommended)).toEqual(model.recommended);
  const result = model.grade(model.recommended);
  expect(result.final).toBeCloseTo(model.titles.get(model.recommended[6]));
  expect(result.all).toBeLessThanOrEqual(Math.min(result.quarter, result.semi, result.final));
  const rows = board.matches.map((match, index) => {
    const [a, b] = model.sides(index, model.recommended);
    return { event: { id: board.eventId }, match_id: match.id ?? index, start_time: match.start, best_of: match.bo,
      team1: { id: a }, team2: { id: b }, winner: model.recommended[index] === a ? "team1" : "team2" };
  });
  expect(playoffResults(board, rows, model.sides)).toEqual(model.recommended);
  expect(playoffResults(board, rows.slice(0, 4), model.sides)).toEqual([...model.recommended.slice(0, 4), null, null, null]);
});

test("the archived Chinese Pick’Em edits, exports and shares the Singapore playoffs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value) => { window.playoffLink = value; } },
    });
    window.cardLabels = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (label, ...args) {
      window.cardLabels.push(label);
      return fillText.call(this, label, ...args);
    };
  });
  await page.goto("./zh/pickem/playoffs/");
  await expect(page.getByRole("heading", { name: "淘汰赛对阵" })).toBeVisible();
  await expect(page.locator("article.playoff-match")).toHaveCount(7);
  await expect(page.locator(".playoff-team.advanced")).toHaveCount(7);
  await expect(page.locator(".playoff-champion")).toContainText("FURIA");
  await expect(page.locator(".playoff-summary")).toContainText("3–1");
  await expect(page.locator(".playoff-match-meta a")).toHaveCount(7);
  await expect(page.locator(".playoff-match[data-game='6'] b")).toHaveText(["1", "3"]);
  await page.getByRole("button", { name: "我的竞猜" }).click();
  await expect(page.locator(".playoff-team[aria-pressed=true]")).toHaveCount(7);
  const first = page.locator("article[data-game='0']");
  await first.getByRole("button", { name: /Ninjas in Pyjamas/ }).click();
  const semifinal = page.locator("article[data-game='4']");
  await semifinal.getByRole("button", { name: /Ninjas in Pyjamas/ }).click();
  const final = page.locator("article[data-game='6']");
  await expect(final.getByRole("button", { name: /Ninjas in Pyjamas/ })).toBeVisible();
  await expect(final).toContainText("BO5");
  await expect(page.getByRole("link", { name: "第三阶段存档" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "导出竞猜图" }).click(),
  ]);
  const bytes = await readFile(await download.path());
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1440, 930]);
  expect(await page.evaluate(() => window.cardLabels)).toEqual(
    expect.arrayContaining(["四分之一决赛", "半决赛", "总决赛", "Ninjas in Pyjamas"]),
  );

  await page.getByRole("button", { name: "复制分享链接" }).click();
  const shared = await page.evaluate(() => window.playoffLink);
  expect(shared).toMatch(/\/zh\/pickem\/[^/]+\/#bracket=1\.4411\./);
  await page.goto(shared);
  await expect(page.locator(".playoff-preview")).toBeVisible();
  await expect(semifinal.getByRole("button", { name: /Ninjas in Pyjamas/ })).toHaveAttribute("aria-pressed", "true");
});

test("home retires the Major banner and the recap covers all four stages", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".schedule")).toBeVisible();
  await expect(page.locator(".champions")).toHaveCount(0);
  await page.getByRole("link", { name: "Major recap" }).click();
  await expect(page.locator(".recap-graphic canvas")).toBeVisible();
  await expect(page.locator(".recap-match")).toHaveCount(8);
  await expect(page.locator(".recap-match strong").first()).toHaveText("FURIA");
  await expect(page.locator(".recap-score").first()).toHaveText("3–1");
  await expect(page.locator(".recap-match").first()).toContainText("56.2%");
  await expect(page.locator(".recap-match").first()).toHaveAttribute("href", /id=2400796/);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("./zh/pickem/");
  for (const stage of ["第一阶段", "第二阶段", "第三阶段"]) {
    await page.getByRole("link", {name: stage}).click();
    await expect(page.locator(".recap-match")).toHaveCount(33);
    await expect(page.locator(".recap-graphic canvas")).toHaveAttribute("height", "1000");
    await page.locator(".recap-graphic button").click();
    await expect(page.locator(".recap-graphic button")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".recap-teams li")).toHaveCount(10);
    await expect(page.locator(".recap-results header")).toContainText(stage === "第三阶段" ? "赛前公开预测" : "历史回测");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
