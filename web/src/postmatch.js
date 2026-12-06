import { t } from "./i18n.js";
import { empty, escape as e, icon, options, table } from "./ui.js";
import { fixed, kd, playerLink, ratingLabel, signed } from "./scorecard.js";
import "./scorecard.css";

const sides = ["team1", "team2"];
const fullSeries = "0";
const metrics = [
  [t("K–D"), kd],
  [t("K–D diff"), player => Number.isFinite(player.kills) && Number.isFinite(player.deaths)
    ? signed(player.kills - player.deaths, 0) : "—"],
  ["ADR", player => fixed(player.adr, 1)],
  ["KAST", player => fixed(player.kast, 1, "%")],
  [t("Round Swing"), player => signed(player.swing, 2, "%")],
];

function mapRow(map, match) {
  const [a, b] = map.rounds;
  const hasRounds = Number.isFinite(a) && Number.isFinite(b);
  const pick = sides.find(side => match[side].id === map.picked_by);
  return `<tr><th scope="row">${e(map.name)}${pick
    ? `<small>${e(t("Picked by {team}", { team: match[pick].name }))}</small>` : ""}</th>
    <td class="${hasRounds && a > b ? "map-win" : ""}">${fixed(a, 0)}</td>
    <td class="${hasRounds && b > a ? "map-win" : ""}">${fixed(b, 0)}</td>
    <td><a href="#player-stats" data-map-order="${map.order}">${t("Player stats")}</a></td></tr>`;
}

function mapPanel(card, match) {
  return `<section id="map-results" class="panel detail-panel" tabindex="-1">
    <h2>${icon("map")}${t("Played maps")}</h2>
    ${card.maps.length ? `<div class="scroll"><table class="played-maps detail-table">
      <thead><tr><th scope="col">${t("Map")}</th>
        ${sides.map(side => `<th scope="col" class="${side}">${e(match[side].name)}</th>`).join("")}
        <th scope="col"><span class="sr">${t("Player stats")}</span></th></tr></thead>
      <tbody>${card.maps.map(map => mapRow(map, match)).join("")}</tbody></table></div>` :
      empty(t(card.administrative ? "This was an administrative result. No maps were played." : "Map scores are unavailable for this match."))}
  </section>`;
}

export function scorecardPanels(card, match) {
  if (!card) return `<section class="panel detail-panel"><h2>${t("Post-match statistics")}</h2>
    ${empty(t("Post-match statistics are unavailable for this match."))}</section>`;
  const dataMaps = [[fullSeries, t("Full series")], ...card.maps.map(map => [map.order, map.name])];
  return `<nav class="detail-nav scorecard-nav" aria-label="${t("Match sections")}">
    <a href="#map-results">${icon("map")}${t("Played maps")}</a>
    <a href="#player-stats">${icon("players")}${t("Player scoreboard")}</a>
    <a href="#player-duel">${icon("analysis")}${t("Compare opponents")}</a></nav>
    ${mapPanel(card, match)}
    <section id="player-stats" class="panel detail-panel" tabindex="-1">
      <header class="stats-tools"><h2>${icon("players")}${t("Player scoreboard")}</h2>
        <label>${t("Stats scope")}<select id="stats-scope">${options(dataMaps)}</select></label>
      </header>
      <p class="detail-note">${t("Select a player to compare this match with their earlier performances.")}</p>
      <div id="scorecard-players"></div>
      <p class="stats-note">${t("ADR is damage per round. KAST counts rounds with a kill, assist, survival or traded death.")} <a href="https://www.hltv.org/news/42485/introducing-rating-30">${t("How HLTV calculates ratings")}</a></p>
    </section>
    <section id="player-duel" class="panel detail-panel" tabindex="-1">
      <h2>${icon("analysis")}${t("Compare opponents")}</h2>
      <p class="detail-note">${t("Choose one player from each team to compare their stats for the selected map or full series.")}</p>
      <div id="scorecard-duel"></div>
    </section>`;
}

function sameRatingVersion(rows) {
  const versions = new Set(rows.filter(player => Number.isFinite(player.rating)).map(player => player.rating_version));
  return versions.size === 1 ? [...versions][0] : null;
}

function scoreboard(match, groups, players) {
  const version = sameRatingVersion(players);
  const swipeNote = `<p class="detail-note stats-swipe-note">${t("Swipe a table sideways for more stats.")}</p>`;
  const columns = players.some(player => Number.isFinite(player.swing)) ? metrics : metrics.slice(0, -1);
  return swipeNote + sides.map((side, i) => {
    const team = match[side].name;
    const rated = groups[i];
    return `<section class="stat-team ${side}"><h3>${e(team)}</h3>${rated.length ? table(
      [t("Player"), ratingLabel(version), ...columns.map(([label]) => label)],
      rated.map(player => [
        `<a class="scorecard-player" href="${e(playerLink(player.id, match.match_id))}">${e(player.nick)}${icon("right")}</a>`,
        `<strong>${fixed(player.rating, 2)}</strong>${
          !version && player.rating_version ? `<small>${e(ratingLabel(player.rating_version))}</small>` : ""}`,
        ...columns.map(([, value]) => e(value(player))),
      ]),
      t("{team} player statistics", { team }),
      { scrollLabel: t("{team} player statistics", { team }) },
    ) : empty(t("No player statistics are available for this team."))}</section>`;
  }).join("");
}

function duelTable(first, second) {
  const [a, b] = [first.rating, second.rating];
  const version = first.rating_version && first.rating_version === second.rating_version ? first.rating_version : null;
  const gap = version && Number.isFinite(a) && Number.isFinite(b) ? a - b : null;
  const rating = (player) => fixed(player.rating, 2) +
    (player.rating_version ? `<small>${e(ratingLabel(player.rating_version))}</small>` : "");
  return `<div class="duel-rating" aria-live="polite">
      <div class="team1"><span>${e(first.nick)}</span><strong>${fixed(a, 2)}</strong></div>
      <p>${gap === null ? e(t("Rating gap unavailable")) :
        Math.abs(gap) < 0.005 ? e(t("Rating tied")) :
        e(t("{player} leads by {gap}", { player: gap > 0 ? first.nick : second.nick, gap: Math.abs(gap).toFixed(2) }))}</p>
      <div class="team2"><span>${e(second.nick)}</span><strong>${fixed(b, 2)}</strong></div>
    </div>` + table(
    [t("Metric"), first.nick, second.nick],
    [[e(ratingLabel(version)), version ? fixed(a, 2) : rating(first), version ? fixed(b, 2) : rating(second)],
      ...metrics.filter(([label]) => label !== t("Round Swing") || Number.isFinite(first.swing) || Number.isFinite(second.swing))
        .map(([label, value]) => [e(label), e(value(first)), e(value(second))])],
    t("Opponent comparison"),
  );
}

export function bindScorecard(root, card, match) {
  if (!card) return;
  const scope = root.querySelector("#stats-scope");
  const playersHost = root.querySelector("#scorecard-players");
  const duel = root.querySelector("#scorecard-duel");
  const selected = [undefined, undefined];

  function update() {
    const players = card.stats[scope.value] ?? [];
    const groups = sides.map(side => players.filter(player => player.side === side)
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.nick.localeCompare(b.nick)));
    playersHost.innerHTML = players.length ? scoreboard(match, groups, players) :
      empty(t(card.administrative ? "No player statistics were recorded for this result." :
        "No player statistics were recorded for the selected scope."));
    if (groups.some(group => !group.length)) {
      duel.innerHTML = empty(t("Opponent comparison needs statistics for both teams."));
      return;
    }

    duel.innerHTML = `<div class="stats-controls">${groups.map((group, i) => `<label>
      ${e(match[sides[i]].name)}<select>${options(group.map(player => [player.id, player.nick]))}</select>
      </label>`).join("")}</div><div class="duel-stat-values"></div>`;
    const selects = [...duel.querySelectorAll("select")];
    function compare() {
      const [a, b] = groups.map((group, i) => group.find(player => String(player.id) === selects[i].value));
      duel.querySelector(".duel-stat-values").innerHTML = duelTable(a, b);
    }
    selects.forEach((select, i) => {
      if (groups[i].some(player => String(player.id) === selected[i])) select.value = selected[i];
      select.addEventListener("change", () => {
        selected[i] = select.value;
        compare();
      });
    });
    compare();
  }

  scope.addEventListener("change", update);
  root.querySelectorAll("[data-map-order]").forEach(link => link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    scope.value = link.dataset.mapOrder;
    update();
  }));
  update();
}
