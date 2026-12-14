import { boardKey } from "../pickem/identity.js";
import { playoffModel, playoffResults } from "../pickem/knockout.js";
import { localizedPage, locale, t, viewLink } from "./i18n.js";
import { art } from "./pick-assets.js";
import { downloadPickFile, sharedBracket, shareUrl } from "./pick-share.js";
import { escape, feed, icon, pct } from "./ui.js";
import "./playoffs.css";

const rounds = [
  { name: "Quarterfinals", indices: [0, 1, 2, 3] },
  { name: "Semifinals", indices: [4, 5] },
  { name: "Grand final", indices: [6] },
];
const same = (first, second) => first.every((id, index) => id === second[index]);

export function renderPlayoffs(root, board, swissKey) {
  const model = playoffModel(board);
  const key = "csmpa:playoffs:" + boardKey(board);
  const names = board.teams;
  const teamName = (id) => names[id] ?? t("Awaiting winner");
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  const dateText = (value) => date.format(new Date(value));
  const valid = (picks) => Array.isArray(picks) && picks.length === board.matches.length && same(picks, model.normalize(picks));
  const fmt = (probability) => probability == null ? "—" : pct(probability);
  let own = model.recommended.slice();
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (valid(saved)) own = saved;
  } catch {}
  const incoming = sharedBracket(location.hash);
  let preview = valid(incoming);
  let picks = preview ? incoming : own;
  const completed = board.results?.length === board.matches.length;
  let results = completed ? board.results.map((game) => game.winner) : [];
  let showResults = completed && !preview;
  const finalScore = (game) => Math.max(...game.score) + "–" + Math.min(...game.score);

  root.innerHTML = `<div id="major-hub" class="playoff-hub">
    <header class="page-head hub-hero"><div class="hub-event"><img class="event-emblem" src="${art("pgl")}" alt=""><div><h2>${escape(t(board.event))}</h2><h1>${t("Major Pick’Em")}</h1></div></div>
      <div class="hub-actions"><button type="button" class="export-image">${icon("download")} ${t("Download image")}</button>
        <button type="button" class="share-picks">${icon("link")} ${t("Copy share link")}</button>
        <span class="share-status" role="status"></span>
        <input class="share-url" type="url" readonly hidden aria-label="${t("Pick’Em share link")}">
      </div></header>
    <div class="playoff-toolbar"><div class="playoff-tabs"><strong aria-current="page">${t("Playoffs")}</strong><a href="${localizedPage(`pickem/${swissKey}/`)}">${t("Stage 3 archive")}</a></div>
      ${completed ? `<button class="switch-bracket" type="button"></button>` :
        `<span>${escape(t("Starts {time}", { time: dateText(board.firstMatch) }))}</span>`}</div>
    <div class="playoff-preview" hidden><strong>${t("Shared picks preview")}</strong>
      <button type="button" class="take-picks">${t("Use these picks")}</button>
      <button type="button" class="leave-preview">${t("Back to my picks")}</button></div>
    <section class="playoff-summary" aria-label="${t("Playoff Pick’Em probabilities")}"></section>
    <section class="playoff-body" aria-labelledby="playoff-title">
      <header><div><h2 id="playoff-title">${t("Playoff bracket")}</h2>
        <p>${t("Choose a winner in each series to build your bracket.")}</p></div>
        <button type="button" class="restore">${t("Restore model picks")}</button></header>
      <div class="playoff-frame"><svg class="playoff-lines" aria-hidden="true"></svg><div class="playoff-grid"></div></div>
    </section>
    <footer class="playoff-foot">
      <p class="playoff-instructions">${t("The recommended bracket maximizes the chance of hitting all three accuracy targets.")} ${t("Accuracy targets require at least two correct quarterfinals, one correct semifinal and the correct champion. Submit all seven official picks in CS2 before the playoffs begin.")}</p>
      <p class="playoff-odds">${escape(t("Odds are frozen before the playoffs. Later-round win probabilities assume the two teams shown meet. Snapshot: {time}.", { time: dateText(board.asOf) }))}</p>
      <p><a href="https://www.pglesports.com/cs2/pgl-major-singapore-2026/">${t("PGL schedule and bracket")}</a><a href="https://blast.tv/major/pickems/">${t("Official Pick’Em challenges")}</a></p>
    </footer>
  </div>`;

  const hub = root.querySelector("#major-hub");
  const summary = hub.querySelector(".playoff-summary");
  const grid = hub.querySelector(".playoff-grid");
  const lines = hub.querySelector(".playoff-lines");
  function drawConnections() {
    if (!lines.clientWidth) return;
    const origin = grid.getBoundingClientRect();
    const boxes = [...grid.querySelectorAll(".playoff-match, .playoff-champion > div")].map((element) => element.getBoundingClientRect());
    const edges = board.matches.flatMap((match, index) => (match.from ?? []).map((parent) => [parent, index]));
    edges.push([board.matches.length - 1, board.matches.length]);
    lines.innerHTML = edges.map(([from, to]) => {
      const a = boxes[from], b = boxes[to];
      const x1 = a.right - origin.left, x2 = b.left - origin.left;
      const y1 = a.top + a.height / 2 - origin.top, y2 = b.top + b.height / 2 - origin.top;
      const mid = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1} H${mid} V${y2} H${x2}" />`;
    }).join("");
  }
  new ResizeObserver(drawConnections).observe(grid);
  const shareStatus = hub.querySelector(".share-status");
  const linkField = hub.querySelector(".share-url");
  const clearFeedback = () => {
    linkField.hidden = true;
    shareStatus.textContent = "";
  };

  function currentView() {
    const accuracy = model.grade(picks);
    const complete = picks.every((id) => id != null);
    const bracket = showResults ? results : picks;
    const champion = bracket[6];
    return {
      showResults,
      totalLabel: showResults ? t("Grand final") + " · BO5" : t("Chance to hit all three accuracy targets"),
      championLabel: showResults ? t("Champion") : t("Your champion"),
      all: showResults ? finalScore(board.results[6]) : complete ? fmt(accuracy.all) : "—",
      champion: champion == null ? null : { name: teamName(champion), id: champion, chance: fmt(model.titles.get(champion)) },
      metrics: showResults ? [
        [t("Champion"), teamName(champion)],
        [t("Runner-up"), teamName(model.sides(6, results).find((id) => id !== champion))],
        [t("Third place"), board.thirdPlace],
      ] : [
        [t("2+ quarterfinals"), fmt(accuracy.quarter)],
        [t("1+ semifinals"), fmt(accuracy.semi)],
        [t("Correct champion"), fmt(accuracy.final)],
      ],
      rounds: rounds.map((round) => ({
        name: t(round.name),
        matches: round.indices.map((index) => {
          const [a, b] = model.sides(index, bracket);
          const p = model.chance(index, a, b);
          const spec = board.matches[index];
          const actual = showResults ? board.results[index] : null;
          return {
            index, bo: spec.bo, id: actual?.id ?? spec.id, date: dateText(actual?.start ?? spec.start), actual: results[index] ?? null,
            teams: [a, b].map((id, side) => ({
              id, name: teamName(id), art: art(id), selected: id != null && id === bracket[index],
              chance: actual ? String(actual.score[side]) : fmt(p == null ? null : side === 0 ? p : 1 - p),
            })),
          };
        }),
      })),
    };
  }

  function paint(focus) {
    const view = currentView();
    hub.querySelector(".playoff-preview").hidden = !preview || showResults;
    if (completed) {
      const draftLabel = preview ? t("Shared picks preview") : t("My picks");
      hub.querySelector(".switch-bracket").textContent = showResults ? draftLabel : t("Playoff results");
      hub.querySelector(".restore").hidden = showResults;
      hub.querySelector(".share-picks").hidden = showResults;
      hub.querySelector(".export-image").innerHTML = icon("download") + " " + t(showResults ? "Download bracket" : "Download image");
      hub.querySelector(".playoff-body header p").textContent = t(showResults
        ? "The highlighted teams advanced. Scores show maps won." : "Choose a winner in each series to build your bracket.");
      hub.querySelector(".playoff-instructions").hidden = true;
      hub.querySelector(".playoff-odds").hidden = showResults;
      summary.setAttribute("aria-label", t(showResults ? "Playoff results" : "Playoff Pick’Em probabilities"));
    }
    hub.querySelector(".restore").disabled = same(picks, model.recommended);
    const finished = results.filter((id) => id != null).length;
    const hits = picks.filter((id, index) => id != null && id === results[index]).length;
    summary.innerHTML = `<div class="playoff-total" role="status"><strong>${view.all}</strong><span>${view.totalLabel}</span></div>
      <dl>${view.metrics.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      ${finished && !showResults ? `<p role="status">${t("{hits} correct · {finished} of 7 played", { hits, finished })}</p>` : ""}`;
    grid.innerHTML = view.rounds.map((round) => `<section class="playoff-round"><h3>${round.name}</h3><div class="playoff-round-games">
      ${round.matches.map((match) => `<article class="playoff-match" data-game="${match.index}">
        <div class="playoff-match-meta"><span>BO${match.bo} · ${escape(match.date)}</span>
        ${match.id ? `<a aria-label="${escape(t("Match details") + " · " + match.teams.map(({ name }) => name).join(" / "))}" href="${viewLink("match", { id: match.id })}">${icon("external")}</a>` : ""}</div>
        ${match.teams.map((team) => team.id == null
          ? `<div class="playoff-team playoff-placeholder"><span>${escape(team.name)}</span></div>`
          : showResults ? `<div class="playoff-team${team.selected ? " advanced" : ""}">
              <img src="${team.art}" alt=""><span>${escape(team.name)}</span><b>${team.chance}</b></div>`
          : `<button type="button" class="playoff-team" data-game="${match.index}" data-team="${team.id}" aria-pressed="${team.selected}">
              ${team.art ? `<img src="${team.art}" alt="">` : ""}<span>${escape(team.name)}</span>
              <b>${team.chance}</b>${team.selected ? icon("check") : ""}</button>`).join("")}
        ${showResults || match.actual == null ? "" : `<p class="playoff-result">${escape(t("Result: {team}", { team: teamName(match.actual) }))}</p>`}
        </article>`).join("")}</div></section>`).join("") + `
      <section class="playoff-champion"><h3>${view.championLabel}</h3><div>
        ${view.champion && art(view.champion.id) ? `<img src="${art(view.champion.id)}" alt="">` : ""}
        <strong>${escape(view.champion?.name ?? t("Pick the final winner"))}</strong>
        ${view.champion && !showResults ? `<p>${escape(t("Pre-playoff title chance: {chance}", { chance: view.champion.chance }))}</p>` : ""}</div></section>`;
    drawConnections();
    if (focus) grid.querySelector(`button[data-game="${focus.index}"][data-team="${focus.id}"]`)?.focus({ preventScroll: true });
  }

  function save(next, focus) {
    picks = next;
    if (!preview) {
      own = picks;
      try { localStorage.setItem(key, JSON.stringify(picks)); } catch {}
    }
    clearFeedback();
    paint(focus);
  }
  function exitPreview(keep) {
    preview = false;
    history.replaceState(null, "", location.pathname + location.search);
    save(keep ? picks : own);
    hub.querySelector(".share-picks").focus({ preventScroll: true });
  }
  async function copy() {
    const snapshot = picks;
    linkField.value = shareUrl(board, snapshot);
    try {
      await navigator.clipboard.writeText(linkField.value);
      if (picks !== snapshot || showResults) return;
      linkField.hidden = true;
      shareStatus.textContent = t("Pick’Em link copied.");
    } catch {
      if (picks !== snapshot || showResults) return;
      linkField.hidden = false;
      linkField.focus();
      linkField.select();
      shareStatus.textContent = t("Copy the selected link to share your picks.");
    }
  }
  async function exportImage(button) {
    const view = currentView();
    button.disabled = true;
    shareStatus.textContent = t("Preparing Pick’Em image…");
    try {
      const { playoffImage } = await import("./playoff-image.js");
      const image = await playoffImage(board, view);
      downloadPickFile(image, `csmpa-pickem-${boardKey(board)}.png`);
      shareStatus.textContent = t("Pick’Em image download started.");
    } catch {
      shareStatus.textContent = t("Could not create the image. Try again.");
    } finally {
      button.disabled = false;
    }
  }

  hub.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.matches(".switch-bracket")) {
      showResults = !showResults;
      clearFeedback();
      paint();
    } else if (button.matches(".playoff-team")) {
      const index = Number(button.dataset.game);
      const id = Number(button.dataset.team);
      const next = picks.slice();
      next[index] = id;
      save(model.normalize(next), { index, id });
    } else if (button.matches(".restore")) save(model.recommended.slice());
    else if (button.matches(".share-picks")) void copy();
    else if (button.matches(".export-image")) void exportImage(button);
    else if (button.matches(".take-picks")) {
      if (!same(own, model.recommended) && !same(own, picks) &&
          !window.confirm(t("Replace your current picks with this draft?"))) return;
      exitPreview(true);
    } else if (button.matches(".leave-preview")) exitPreview(false);
  });
  window.addEventListener("hashchange", () => {
    const bracket = sharedBracket(location.hash);
    preview = valid(bracket);
    showResults = completed && !preview;
    picks = preview ? bracket : own;
    clearFeedback();
    if (!preview && bracket !== undefined) shareStatus.textContent = t("This Pick’Em link is invalid.");
    paint();
  });

  paint();
  if (!preview && incoming !== undefined) shareStatus.textContent = t("This Pick’Em link is invalid.");
  if (!completed && Date.now() >= Date.parse(board.firstMatch)) {
    void Promise.all([feed("history"), feed("upcoming")]).then(([historyFeed, upcomingFeed]) => {
      if (historyFeed.mock || upcomingFeed.mock) return;
      results = playoffResults(board, [...historyFeed.data.matches, ...(upcomingFeed.data.schedule ?? [])], model.sides);
      paint();
    }).catch(() => {});
  }
}
