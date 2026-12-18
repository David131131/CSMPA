import stages from "../pickem/singapore-results.json";
import { t, viewLink } from "./i18n.js";
import { escape, pct, icon } from "./ui.js";
import { art } from "./pick-assets.js";
import { roundEdges } from "./swiss-edges.js";
import { pickImage } from "./pick-image.js";
import { playoffImage } from "./playoff-image.js";
import board from "../pickem/playoffs.json";
import ids from "../pickem/singapore-teams.json";
import "./major-recap.css";

const labels = ["Stage 1", "Stage 2", "Stage 3", "Playoffs"];
const winner = (match) => match[match.winner];

function qualifiers(matches) {
  const teams = new Map();
  for (const match of matches) {
    for (const name of [match.a, match.b]) {
      const record = teams.get(name) ?? { name, wins: 0, losses: 0 };
      if (winner(match) === name) record.wins++;
      else record.losses++;
      teams.set(name, record);
    }
  }
  const ranked = [...teams.values()].sort((a, b) => a.losses - b.losses || a.name.localeCompare(b.name));
  return { teams, groups: [
    ["3–0", ranked.filter(team => team.wins === 3 && !team.losses).map(team => team.name)],
    [t("Other qualifiers"), ranked.filter(team => team.wins === 3 && team.losses).map(team => team.name)],
    ["0–3", ranked.filter(team => team.losses === 3 && !team.wins).map(team => team.name)],
  ] };
}

function matchRow(match) {
  const score = match.score.split("-");
  if (match.winner === "b") score.reverse();
  const team = (name, probability) => `<span>${escape(name)} <b>${pct(probability)}</b></span>`;
  return `<a class="recap-match" href="${escape(viewLink("match", { id: match.id }))}">
    <div class="recap-odds">${team(match.a, match.p)}${team(match.b, 1 - match.p)}
      <div aria-hidden="true"><i style="width:${match.p * 100}%"></i></div>
    </div>
    <strong>${escape(winner(match))}</strong>
    <span class="recap-score">${escape(score.join("–"))}</span>${icon("right")}
  </a>`;
}

export function render(root) {
  const stage = Number(new URLSearchParams(location.search).get("stage") || 4);
  const index = stages[stage - 1] ? stage - 1 : 3;
  const matches = stages[index];
  const hits = matches.filter(m => m.p !== 0.5 && (m.p > 0.5) === (m.winner === "a")).length;
  const swiss = index < 3 ? qualifiers(matches) : null;
  const groups = index === 3 ? [
    [t("Quarterfinal winners"), matches.slice(0, 4).map(winner)],
    [t("Semifinal winners"), matches.slice(4, 6).map(winner)],
    [t("Champion"), [winner(matches.at(-1))]],
  ] : swiss.groups;
  const rounds = index === 3 ? [
    [t("Grand final"), matches.slice(7)], [t("Third-place match"), matches.slice(6, 7)],
    [t("Semifinals"), matches.slice(4, 6)], [t("Quarterfinals"), matches.slice(0, 4)],
  ] : [["", matches]];
  root.innerHTML = `<header class="page-head"><div><h1>${t("Singapore Major 2026")}</h1></div></header>
    <nav class="recap-tabs" aria-label="${t("Major stage")}">
      ${labels.map((label, i) => `<a href="${escape(viewLink("pickem", { stage: i + 1 }))}" ${i === index ? 'aria-current="page"' : ""}>${t(label)}</a>`).join("")}
    </nav>
    <div class="recap-graphic"></div>
    <div class="recap-teams">${groups.map(([label, names]) => `<section class="panel"><h2>${label}</h2>
      <ul>${names.map(name => `<li>${escape(name)}</li>`).join("")}</ul></section>`).join("")}</div>
    <section class="panel recap-results">
      <header><h2>${t("Match results")}</h2><span>${t(matches[0].source === "live" ? "Pre-match forecasts" : "Historical backtest")} · ${t("{hits} of {total} correct", { hits, total: matches.length })}</span></header>
      <div class="recap-head"><span>${t("Model win probabilities")}</span><span>${t("Actual winner")}</span><span>${t("Final score")}</span></div>
      ${rounds.map(([title, rows]) => `${title ? `<h3>${title}</h3>` : ""}${rows.map(matchRow).join("")}`).join("")}
    </section>`;
  const frame = root.querySelector(".recap-graphic");
  const source = t(matches[0].source === "live" ? "Pre-match forecasts" : "Historical backtest");
  const tally = hits + " / " + matches.length;
  const graphic = swiss ? pickImage({
    recap: true, event: t("Singapore Major 2026"), stage: t(labels[index]), replay: t("Swiss stage"),
    probability: tally, chanceLabel: t("Correct match predictions"),
    score: { value: pct(hits / matches.length), label: source },
    field: [...swiss.teams.keys()].map(name => ({ name, id: ids[name], art: art(ids[name]) })),
    groups: groups.map(([, names], i) => ({
      key: ["unbeaten", "advance", "winless"][i], record: ["3–0", "3–1 / 3–2", "0–3"][i],
      label: t(["Undefeated", "Advance", "Winless"][i]),
      slots: names.map(name => {
        const { wins, losses } = swiss.teams.get(name);
        return { name, id: ids[name], chance: wins + "–" + losses };
      }),
    })),
    openingPairs: matches.slice(0, 8).map(m => [m.a, m.b]),
    roundEdges, emblem: art("pgl"), backdrop: art("skyline"),
  }) : playoffImage(board, {
    recap: true, showResults: true, all: tally, totalLabel: t("Correct match predictions"),
    metrics: [[source, pct(hits / matches.length)]],
    championLabel: t("Champion"), champion: { name: winner(matches[7]), id: ids[winner(matches[7])] },
    // The third-place match belongs in the table only.
    rounds: [rounds[3], rounds[2], rounds[0]].map(([name, rows]) => ({
      name, matches: rows.map(m => ({
        bo: m === matches[7] ? 5 : 3, date: t("Final score"),
        teams: ["a", "b"].map((side, i) => ({
          id: ids[m[side]], name: m[side], selected: side === m.winner, chance: m.score.split("-")[i],
        })),
      })),
    })),
  });
  graphic.then(canvas => {
    if (!frame.isConnected) return;
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", t("Zoom bracket"));
    button.setAttribute("aria-pressed", "false");
    button.append(canvas);
    button.onclick = () => button.setAttribute("aria-pressed", String(frame.classList.toggle("zoomed")));
    frame.append(button);
    frame.nextElementSibling.classList.add("sr");
  }).catch(error => console.warn("Using text results", error));
}
