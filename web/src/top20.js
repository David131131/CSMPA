import forecast from "../top20/forecast.json";
import { art } from "./pick-assets.js";
import { locale, t } from "./i18n.js";
import { escape as e, icon } from "./ui.js";
import "./top20.css";

const signatures = import.meta.glob("./assets/top20/*.png", { eager: true, query: "?url", import: "default" });
const players = forecast.players.map((p, i) => ({ ...p, rank: i + 1 }));
const splitNames = ["vs Top 5", "vs Top 10", "Playoffs", "Major main stages"];
const index = value => Number.isFinite(value) ? value.toFixed(3) : "—";
const target = p => "player-" + p.id;

function podium(p) {
  const signature = signatures[`./assets/top20/${p.name}.png`];
  return `<a class="annual-card" href="#${target(p)}">
    <span class="annual-medal">0${p.rank}</span>
    <img src="${signature || art(p.teamId)}" alt="" width="160" height="160" fetchpriority="high">
    <strong>${e(p.name)}</strong><span>${e(p.team)}</span>
  </a>`;
}

// Keep a common scale and leave gaps for quarters without recorded maps.
function spark(values) {
  const points = values.map((v, i) => v === null ? null : [3 + i * 33, 32 - (v - 0.75) * 37]);
  const line = points.map((p, i) => p ? (points[i - 1] ? "L" : "M") + p.join(" ") : "").join(" ");
  return `<svg class="annual-spark" viewBox="0 0 105 36" aria-hidden="true">
    <path d="M3 22.75H102" stroke="var(--line)" stroke-dasharray="3 3"/>
    <path d="${line}" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linejoin="round"/>
    ${points.map(p => p ? `<circle cx="${p[0]}" cy="${p[1]}" r="2.8" fill="currentColor"/>` : "").join("")}
  </svg>`;
}

function awards(p) {
  return ["mvp", "evp"].flatMap(type => p[type].map(id => {
    const event = forecast.events[id];
    return `<li><b class="${type}">${type.toUpperCase()}</b>
      <a href="${e(event.url)}" target="_blank" rel="noopener noreferrer">${e(t(event.name))} ${icon("external")}</a></li>`;
  })).join("");
}

function profile(p) {
  return `<div class="annual-profile">
    <section><h3>${t("Form Index by quarter")} · ${t("{n} maps", {n:p.maps})}</h3>
      <dl class="annual-quarters">${p.quarters.map((v, i) =>
        `<div><dt>Q${i + 1}</dt><dd>${index(v)}</dd></div>`).join("")}</dl>
      <h3>${t("Single-year model ranks")}</h3>
      <p>${t("The 2024 model ranks this player #{a}, the 2025 model #{b}.", {a: p.ranks[0], b: p.ranks[1]})}</p>
      <a href="https://www.hltv.org/player/${p.id}/x" target="_blank" rel="noopener noreferrer">${t("Player on HLTV")} ${icon("external")}</a>
    </section>
    <section><h3>${t("Form Index by matchup and stage")}</h3>
      <dl class="annual-splits">${p.splits.map((s, i) =>
        `<div><dt>${t(splitNames[i])}</dt><dd>${t("{n} maps", {n: s.maps})}</dd><dd>${index(s.form)}</dd></div>`).join("")}</dl>
    </section>
    <section><h3>${t("Event awards")}</h3><ul>${awards(p)}</ul></section>
  </div>`;
}

function row(p) {
  const sticker = art(p.teamId);
  return `<details class="annual-player" id="${target(p)}" data-rank="${p.rank}">
    <summary class="annual-grid">
      <span class="annual-rank">${String(p.rank).padStart(2, "0")}</span>
      <span class="annual-name">${sticker ? `<img src="${sticker}" width="48" height="48" alt="">` : ""}
        <span><strong>${e(p.name)}</strong><small>${e(p.team)}</small></span></span>
      <span class="annual-maps">${p.maps}</span>
      ${spark(p.quarters)}
      <b class="annual-form">${index(p.form)}</b>
      <span class="annual-top5">${index(p.splits[0].form)}</span>
      <span class="annual-award-count">${p.mvp.length}<span class="sr"> MVP</span></span>
      <span class="annual-award-count">${p.evp.length}<span class="sr"> EVP</span></span>
      ${icon("down")}
    </summary>
    ${profile(p)}
  </details>`;
}

function method() {
  const old = forecast.previous[2025], now = forecast.tuned[2025];
  return `<details class="annual-method" id="method">
    <summary>${icon("model")} ${t("How the ranking works")} ${icon("down")}</summary>
    <div><p>${t("We trained a pairwise ranking model on the 2024 and 2025 lists. It compares players using event strength, awards, performance against top teams, consistency and playoff experience.")}</p>
    <p>${t("The pool includes players with at least 35 maps across four event IDs. Teams reflect each player’s last recorded appearance. Major splits exclude preliminary stages. A dash means no maps were recorded.")}</p>
    <p>${t("The updated model separates top-five opposition and downweights comparisons with unlisted players. In the 2025 replay, the previous and updated models selected {a} and {b} of the 20 players, with {c} and {d} exact positions respectively.", {a: old.hit20, b: now.hit20, c: old.exact, d: now.exact})}</p>
    <p>${t("Both years informed tuning. Historical scores reflect later revisions, so this replay cannot measure future accuracy.")}</p>
    <div class="annual-links"><a href="https://www.hltv.org/news/40608/top-20-players-of-2024-final-list">HLTV 2024 ${icon("external")}</a>
    <a href="https://www.hltv.org/news/43492/top-20-players-of-2025-final-list">HLTV 2025 ${icon("external")}</a>
    <a href="https://github.com/${__GITHUB_REPOSITORY__}/tree/main/web/top20">${t("Model source")} ${icon("github")}</a></div></div>
  </details>`;
}

export function render(root) {
  const through = new Date(forecast.through).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "UTC" });
  root.innerHTML = `<div class="annual">
    <header class="page-head annual-hero">
      <div class="annual-intro">
        <div class="annual-kicker">${icon("trophy")} ${forecast.year} &nbsp; / &nbsp; CSMPA</div>
        <h1>HLTV <span>TOP 20</span><small>${t("Player predictions")}</small></h1>
        <p>${t("Independent forecast through {date}", {date: through})}</p>
      </div>
      <div class="annual-podium">${players.slice(0, 3).map(podium).join("")}</div>
    </header>
    <section class="annual-leaders" aria-labelledby="annual-title">
      <div class="annual-tools"><div><h2 id="annual-title">${t("Predicted standings")}</h2>
        <p>${t("{players} candidates · {maps} maps · Awards from {events} events", {
          players: forecast.candidates, maps: forecast.maps.toLocaleString(locale), events: forecast.awardEvents
        })}</p></div>
        <div class="annual-controls">
          <div class="annual-switch"><button aria-pressed="true">Top 20</button><button aria-pressed="false">${t("Next five")}</button></div>
          <select aria-label="${t("Sort players by")}">
            <option value="rank">${t("Predicted rank")}</option><option value="form">Form Index</option>
            <option value="top5">${t("vs Top 5")}</option><option value="mvp">MVP</option><option value="evp">EVP</option>
          </select>
        </div>
      </div>
      <p class="annual-note">${t("CSMPA Form Index averages HLTV map scores by rounds played. Open a player to see their splits and awards.")} <a href="#method">${t("Methodology")}</a></p>
      <div class="annual-board">
        <div class="annual-grid annual-columns">
          <span>#</span><span>${t("Player")}</span><span class="annual-maps">${t("Maps")}</span>
          <span class="annual-spark">Q1 – Q4</span><span class="annual-index-label">Form Index</span>
          <span class="annual-top5">${t("vs Top 5")}</span><span>MVP</span><span>EVP</span><span></span>
        </div>
        <div class="annual-list"></div>
      </div>
    </section>
    ${method()}
  </div>`;
  const list = root.querySelector(".annual-list");
  const sort = root.querySelector(".annual-tools select");
  const tabs = root.querySelectorAll(".annual-switch button");
  const nodes = new Map(players.map(p => {
    const template = document.createElement("template");
    template.innerHTML = row(p);
    return [p, template.content.firstElementChild];
  }));
  const scores = {
    rank: p => -p.rank, form: p => p.form, top5: p => p.splits[0].form ?? -1,
    mvp: p => p.mvp.length, evp: p => p.evp.length,
  };
  let group = 0;
  function show(next) {
    root.querySelector(".annual-board").classList.toggle("by-top5", sort.value === "top5");
    group = next;
    tabs.forEach((button, i) => button.setAttribute("aria-pressed", String(i === group)));
    const selected = group ? players.slice(20) : players.slice(0, 20);
    const score = scores[sort.value];
    selected.sort((a, b) => score(b) - score(a));
    list.replaceChildren(...selected.map(p => nodes.get(p)));
  }
  tabs.forEach((button, i) => button.onclick = () => {
    if (i !== group && location.hash.startsWith("#player-")) history.replaceState(null, "", location.pathname + location.search);
    show(i);
  });
  list.addEventListener("click", event => {
    const summary = event.target.closest("summary");
    if (!summary) return;
    const panel = summary.parentElement;
    const base = location.pathname + location.search;
    if (!panel.open) history.replaceState(null, "", base + "#" + panel.id);
    else if (location.hash === "#" + panel.id) history.replaceState(null, "", base);
  });
  sort.onchange = () => show(group);
  show(0);
  function reveal(hash) {
    const p = players.find(player => hash === "#" + target(player));
    const panel = p ? nodes.get(p) : hash === "#method" ? root.querySelector("#method") : null;
    if (!panel) return;
    if (p) show(Number(p.rank > 20));
    panel.open = true;
    panel.querySelector("summary").focus({ preventScroll: true });
    panel.scrollIntoView({block: "start"});
  }
  root.querySelectorAll('.annual a[href^="#"]').forEach(link => link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    reveal(link.hash);
  });
  window.addEventListener("hashchange", () => reveal(location.hash));
  if (location.hash) reveal(location.hash);
}
