import { siteUrl, t, viewLink } from "./i18n.js";

export function validId(id) {
  return /^\d+$/.test(String(id)) && Number.isSafeInteger(Number(id)) && Number(id) > 0;
}

async function read(path) {
  const response = await fetch(siteUrl("data/scorecards/" + path), {
    headers: { Accept: "application/json" }, cache: "no-cache",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load scorecard data");
  return response.json();
}

export async function getScorecard(id) {
  if (!validId(id)) return null;
  const data = await read(`m${Math.floor(Number(id) / 25)}.json`);
  return data?.[Number(id)] ?? null;
}

export async function getPlayer(id) {
  if (!validId(id)) return null;
  return read(`players/${Number(id)}.json`);
}

export function playerLink(id, matchId) {
  return viewLink("player", { id, match: matchId });
}

export function fixed(value, digits, suffix = "") {
  return Number.isFinite(value) ? value.toFixed(digits) + suffix : "—";
}

export function signed(value, digits, suffix = "") {
  if (!Number.isFinite(value)) return "—";
  const label = Math.abs(value).toFixed(digits);
  return (Number(label) === 0 ? "" : value > 0 ? "+" : "−") + label + suffix;
}

export function ratingLabel(version) {
  return version ? t("HLTV Rating {version}", { version }) : t("HLTV Rating");
}

export function kd(player) {
  return Number.isFinite(player.kills) && Number.isFinite(player.deaths)
    ? `${player.kills}–${player.deaths}` : "—";
}
