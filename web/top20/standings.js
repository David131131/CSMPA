// Use the same ordered list in the published HTML and in the ?view=top20 preview.
export function standings(forecast, { locale, translate, escape, logo, signature }) {
  const players = forecast.players.slice(0, 20);
  const forms = players.map(player => player.form);
  const min = Math.min(...forms), max = Math.max(...forms);
  const t = (key, values = {}) => escape(translate(key).replace(/\{(\w+)\}/g, (_, k) => values[k]));
  const date = new Date(forecast.through).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "UTC" });

  function badge(kind, count) {
    return `<span class="award award-${kind.toLowerCase()}${count === 0 ? " is-zero" : ""}">${kind} <b>${count}</b></span>`;
  }

  function playerCard(player, rank) {
    const team = logo(player.teamId);
    const autograph = rank <= 3 && signature(player.name);
    const percent = max === min ? 100 : (player.form - min) / (max - min) * 100;
    return `<li class="contender" id="player-${player.id}" data-rank="${rank}">
      <span class="sr">${t("Rank {n}", {n: rank})}</span>
      <span class="place" aria-hidden="true">${String(rank).padStart(2, "0")}</span>
      ${autograph ? `<img class="autograph" width="150" height="150" src="${escape(autograph)}" alt="">` : ""}
      <div class="identity">
        ${team ? `<img class="team-mark" src="${escape(team)}" width="48" height="48" alt="">` : ""}
        <strong>${escape(player.name)}</strong>
        <span>${escape(player.team)}</span>
      </div>
      <div class="index">
        <span>Form Index</span><b>${player.form.toFixed(3)}</b>
        <span class="index-track" aria-hidden="true"><span style="width:${percent.toFixed(3)}%"></span></span>
      </div>
      <div class="medals">${badge("MVP", player.mvp.length)}${badge("EVP", player.evp.length)}</div>
    </li>`;
  }

  function tier(start, end, className) {
    const label = t("Ranks {first}–{last}", { first: start, last: end });
    return `<section class="standings-tier ${className}" aria-labelledby="${className}-title">
      <h2 id="${className}-title" class="${start === 1 ? "sr" : "tier-title"}">${label}</h2>
      <ol start="${start}" role="list">
        ${players.slice(start - 1, end).map((p, i) => playerCard(p, start + i)).join("")}
      </ol>
    </section>`;
  }

  // Keep the comparison grounded in this forecast even when two players change places.
  const majors = p => p.evp.filter(id => /\bMajor\b/i.test(forecast.events[id]?.name)).length;
  let example = "";
  for (const [i, a] of players.entries()) {
    if (a.mvp.length || majors(a) !== 1) continue;
    const b = players.slice(i + 1).find(p =>
      p.form > a.form && !p.mvp.length && p.evp.length === a.evp.length && !majors(p));
    if (!b) continue;
    example = t("For example, {a} and {b} each earned {count} EVPs. Only {a} earned one at a Major.",
      { a: a.name, b: b.name, count: a.evp.length });
    break;
  }

  return `<article class="annual">
    <header class="page-head awards-intro">
      <div class="awards-label">CSMPA <span aria-hidden="true">/</span> ${t("Player predictions")}</div>
      <h1>${forecast.year} HLTV <span>TOP 20</span><span class="sr"> ${t("Player predictions")}</span></h1>
      <p>${t("Alongside Form Index, we weigh season-long consistency, MVP and EVP awards, and performance against top-five teams.")}</p>
      <details id="method" class="awards-method">
        <summary><span aria-hidden="true">i</span> ${t("How the ranking works")}</summary>
        <div>
          <p>${t("CSMPA Form Index averages HLTV map scores by rounds played. The bars run from the lowest to the highest index in this Top 20. Our model also weighs consistency and playoff performance, so a higher index can rank lower.")}</p>
          <p>${t("Badges show award counts. The model gives more weight to performances and awards at IEM events, especially Cologne, Katowice and Kraków. Major main events carry the most weight.")}</p>
          ${example ? `<p>${example}</p>` : ""}
        </div>
      </details>
    </header>
    ${tier(1, 3, "podium")}
    ${tier(4, 10, "finalists")}
    ${tier(11, 20, "field")}
    <footer>${t("CSMPA independent forecast · Data through {date}", {date})}</footer>
  </article>`;
}
