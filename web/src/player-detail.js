import { t, viewLink } from "./i18n.js";
import { date, empty, escape as e, icon } from "./ui.js";
import { draw } from "./charts.js";
import { fixed, getPlayer, getScorecard, kd, ratingLabel, signed, validId } from "./scorecard.js";
import "./scorecard.css";

function historyTable(rows, referenceId) {
  return `<div class="scroll"><table class="player-history">
    <thead><tr><th scope="col">${t("Date")}</th><th scope="col">${t("Opponent")}</th>
      <th scope="col">${t("HLTV Rating")}</th><th scope="col">${t("K–D")}</th>
      <th scope="col">ADR</th><th scope="col">KAST</th></tr></thead>
    <tbody>${rows.map(row => `<tr${row.id === referenceId ? ' aria-current="true"' : ""}>
      <td><time datetime="${e(row.date)}">${e(date(row.date, { month: "short", day: "numeric", year: "numeric" }))}</time>
        ${row.id === referenceId ? `<small>${t("Selected match")}</small>` : ""}</td>
      <th scope="row"><a href="${e(viewLink("match", { id: row.id }))}">${e(row.opponent)}</a>
        <small>${e(row.team)}</small></th>
      <td><strong>${fixed(row.rating, 2)}</strong>${row.rating_version ? `<small>${e(ratingLabel(row.rating_version))}</small>` : ""}</td>
      <td>${kd(row)}</td><td>${fixed(row.adr, 1)}</td><td>${fixed(row.kast, 1, "%")}</td></tr>`).join("")}</tbody>
  </table></div>`;
}

function mapBreakdown(card, id) {
  const rows = (card?.maps ?? []).flatMap(map => {
    const stats = card.stats[map.order]?.find(row => row.id === id);
    return stats ? [{ map: map.name, ...stats }] : [];
  });
  if (!rows.length) return "";
  return `<section class="panel detail-panel"><h2>${icon("map")}${t("Performance by map")}</h2>
    <div class="scroll"><table class="detail-table">
      <thead><tr><th scope="col">${t("Map")}</th><th scope="col">${t("HLTV Rating")}</th><th scope="col">${t("K–D")}</th><th scope="col">ADR</th><th scope="col">KAST</th></tr></thead>
      <tbody>${rows.map(row => `<tr><th scope="row">${e(row.map)}</th>
        <td>${fixed(row.rating, 2)}${row.rating_version ? `<small>${e(ratingLabel(row.rating_version))}</small>` : ""}</td>
        <td>${kd(row)}</td><td>${fixed(row.adr, 1)}</td><td>${fixed(row.kast, 1, "%")}</td></tr>`).join("")}</tbody>
    </table></div></section>`;
}

export async function playerDetail(root, id, matchId) {
  const profile = await getPlayer(id);
  if (!profile) {
    root.innerHTML = `<header class="page-head"><h1>${t("Player profile")}</h1></header>` +
      empty(t("No player history is available."));
    return;
  }

  const referenceId = validId(matchId) ? Number(matchId) : profile.matches[0]?.id;
  const current = profile.matches.find(row => row.id === referenceId);
  const card = await getScorecard(referenceId).catch(() => null);
  const cutoff = Date.parse(current?.date ?? card?.match.start_time);
  const prior = profile.matches.filter(row => Number.isFinite(cutoff) && Date.parse(row.date) < cutoff).slice(0, 10);
  const rated = current?.rating_version ? prior.filter(row => row.rating_version === current.rating_version &&
    Number.isFinite(row.rating)) : [];
  const baseline = rated.length ? rated.reduce((sum, row) => sum + row.rating, 0) / rated.length : null;
  const difference = Number.isFinite(current?.rating) && baseline !== null ? current.rating - baseline : null;
  const rows = current ? [current, ...prior] : prior;
  document.title = profile.nick + " · CSMPA";
  root.innerHTML = `<header class="page-head match-detail-head">
    <div class="player-profile-links">${referenceId ? `<a class="back-to-schedule" href="${e(viewLink("match", { id: referenceId }))}">${icon("left")} ${t("Back to match")}</a>` : ""}
      <a class="match-link" href="https://www.hltv.org/player/${Number(id)}/x">${t("Player on HLTV")} ${icon("external")}</a></div>
    <div><h1>${e(profile.nick)}</h1>${current ? `<p>${e(current.team)} · ${e(t("vs"))} ${e(current.opponent)}</p>` : ""}</div>
    </header>
    <section class="panel detail-panel"><h2>${icon("analysis")}${t("This match vs earlier form")}</h2>
      <p class="detail-note">${t("History covers the player’s previous 10 S-tier series recorded by CSMPA before this match. The rating comparison uses the same HLTV rating version.")}</p>
      <dl class="player-stat-cards">
        <div><dt>${e(ratingLabel(current?.rating_version))} · ${t("This match")}</dt><dd>${fixed(current?.rating, 2)}</dd></div>
        <div><dt>${e(t("Previous average ({count} series)", { count: rated.length }))}</dt><dd>${fixed(baseline, 2)}</dd></div>
        <div><dt>${t("Rating change from average")}</dt><dd>${signed(difference, 2)}</dd></div>
      </dl>
      <div class="player-trend" id="player-trend"></div>
      ${rows.length ? historyTable(rows, referenceId) : empty(t("No earlier series are recorded for this player."))}
    </section>${mapBreakdown(card, profile.id)}`;

  if (rated.length && Number.isFinite(current?.rating)) {
    const points = [...rated].reverse().concat(current)
      .map(({ rating }, i) => ({ series: i + 1, rating }));
    draw(root.querySelector("#player-trend"), {
      title: t("Player rating trend"),
      chart: "line",
      x: { field: "series", label: t("Series in chronological order") },
      y: { field: "rating", label: ratingLabel(current.rating_version) },
      series: [
        { name: t("Player rating trend"), points },
        { name: t("This match"), points: [points.at(-1)] },
      ],
    });
  }
}
