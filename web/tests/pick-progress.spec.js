import { test, expect } from "@playwright/test";
import { forecast } from "../pickem/swiss.js";
import { boardKey } from "../pickem/identity.js";
import { pickProgress, stageProgress } from "../pickem/progress.js";
import { readFileSync } from "node:fs";

const stage = JSON.parse(readFileSync(new URL("../pickem/stage.json", import.meta.url)));
const schedule = [[2400786,1796536800,4411,12468,0],[2400787,1796545800,4608,11861,0],[2400788,1796554800,4494,7020,0]];
const results = [
  [2400756,1796184000,11283,8474,11283],
  [2400757,1796184000,12394,7969,7969],
  [2400759,1796195700,4494,13286,13286],
  [2400758,1796196000,7020,6665,7020],
  [2400761,1796203500,12468,4608,4608],
  [2400760,1796203800,9565,5995,5995],
  [2400763,1796211600,11861,10621,10621],
  [2400762,1796216400,8297,4411,8297],
  [2400764,1796270400,7020,7969,7020],
  [2400765,1796270400,4494,8474,4494],
  [2400766,1796279400,13286,5995,13286],
  [2400767,1796281800,12394,12468,12468],
  [2400768,1796286900,11283,10621,10621],
  [2400769,1796294700,9565,6665,9565],
  [2400770,1796297100,8297,4608,8297],
  [2400771,1796304900,11861,4411,4411],
  [2400772,1796356800,4494,7969,4494],
  [2400773,1796356800,5995,12468,5995],
  [2400774,1796368200,4608,9565,9565],
  [2400775,1796370600,11283,4411,4411],
  [2400777,1796378400,6665,12394,12394],
  [2400776,1796382000,13286,7020,13286],
  [2400779,1796389200,11861,8474,11861],
  [2400778,1796394000,8297,10621,8297],
  [2400780,1796450400,4411,9565,9565],
  [2400781,1796450400,7969,12468,12468],
  [2400782,1796457600,10621,4494,10621],
  [2400783,1796459100,4608,12394,4608],
  [2400785,1796467800,11861,11283,11861],
  [2400784,1796469900,5995,7020,5995],
];

function rows(input) {
  return input.map(([match_id, seconds, a, b, winner]) => ({
    match_id, start_time: new Date(seconds * 1000).toISOString(),
    event: { id: 8302 }, team1: { id: a }, team2: { id: b },
    ...(winner ? { winner: winner === a ? "team1" : "team2" } : {}),
  }));
}

test("known final-round opponents bound the score and archived picks keep their scoring", () => {
  const board = forecast(stage, 50000, { useMatrix: false });
  const picks = board.teams.filter(t => t.pick).map(({ id, pick: slot }) => ({ id, slot }));
  const archive = rows(results);
  const pending = rows(schedule);
  const unrelated = { ...pending[0], match_id: 42, start_time: "2026-12-10T08:00:00Z" };
  expect(pickProgress(stageProgress(board, archive, [...pending, archive[0], unrelated]), picks))
    .toEqual({ hits: 2, min: 4, max: 4 });
  expect(pickProgress(stageProgress(board, archive, pending.slice(1)), picks))
    .toEqual({ hits: 2, min: null, max: null });

  const custom = picks.map(pick => pick.id === 11283 ? { id: 12468, slot: "advance" } : pick);
  expect(pickProgress(stageProgress(board, archive, pending), custom))
    .toEqual({ hits: 2, min: 4, max: 5 });
  const final = pending.map((match, i) => ({ ...match, winner: i === 0 ? "team2" : "team1" }));
  expect(pickProgress(stageProgress(board, [...archive, ...final], pending), custom))
    .toEqual({ hits: 5, min: 5, max: 5 });
});

test("Pick’Em separates published results from archived odds and scores local changes", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-05T22:00:00Z"));
  const generated_at = "2026-12-05T20:45:22Z";
  await page.route("**/data/history.json", route => route.fulfill({ json: { generated_at, matches: rows(results) } }));
  await page.route("**/data/upcoming.json", route => route.fulfill({ json: { generated_at, matches: rows(schedule) } }));
  await page.goto(`./zh/pickem/${boardKey(stage)}/`);
  const live = page.locator(".pick-stage-progress");
  await expect(live).toContainText("已命中 2/10 项");
  await expect(live).toContainText("最终确定命中 4/10 项");
  await expect(live).toContainText("已无法达到 5 项门槛");
  await expect(page.locator(".pick-summary")).toContainText("赛前模拟");
  await expect(page.locator(".pick-pass")).toHaveText("53.7%");

  await page.locator('.team-slot[data-slot-team="11283"]').click();
  await page.getByRole("dialog").locator('[data-pick="12468"]').click();
  await expect(live).toContainText("最终可能命中 4–5/10 项");
  await expect(live).toContainText("仍有机会达到 5 项门槛");
});
