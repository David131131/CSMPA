import { escape } from "./html.js";

const copy = {
  en: {
    title: "CS2 News",
    description: "Official Counter-Strike 2 announcements and patch notes from Valve.",
    source: "Valve · Steam",
    archive: "All announcements on Steam",
    latest: "Latest announcement",
    earlier: "Recent announcements",
    read: "Read on Steam",
    english: "English original",
    empty: "The announcement list is temporarily unavailable.",
    topics: {
      maps: "Maps", gameplay: "Gameplay", "map-scripting": "Map scripting",
      interface: "Interface", animation: "Animation", music: "Music",
      "x-ray": "X-Ray Scanner", other: "Other changes", major: "Major",
    },
  },
  "zh-CN": {
    title: "CS2 新闻",
    description: "查看 Valve 发布的《反恐精英 2》官方公告和版本更新。",
    source: "Valve · Steam",
    archive: "在 Steam 查看全部公告",
    latest: "最新公告",
    earlier: "近期公告",
    read: "在 Steam 阅读",
    english: "英文原文",
    empty: "暂时无法加载公告列表。",
    topics: {
      maps: "地图", gameplay: "玩法", "map-scripting": "地图脚本",
      interface: "界面", animation: "动画", music: "音乐",
      "x-ray": "X 射线扫描仪", other: "其他改动", major: "Major",
    },
  },
};

export function newsPage(language, feed) {
  const text = copy[language];
  const chinese = language === "zh-CN";
  const steamLanguage = chinese ? "schinese" : "english";
  const archive = `https://steamcommunity.com/app/730/announcements/?l=${steamLanguage}`;
  const formatDate = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const items = (Array.isArray(feed?.items) ? feed.items : []).filter((item) =>
    /^\d+$/.test(item?.id) && item.titles?.en && Number.isFinite(Date.parse(item.published_at)),
  );

  function article(item, featured) {
    const englishOnly = chinese && !item.titles[language];
    const title = item.titles[language] || item.titles.en;
    const href = `https://store.steampowered.com/news/app/730/view/${item.id}?l=${englishOnly ? "english" : steamLanguage}`;
    const tags = (Array.isArray(item.topics) ? item.topics : [])
      .filter((topic) => Object.hasOwn(text.topics, topic))
      .map((topic) => `<span>${text.topics[topic]}</span>`).join("");
    const date = formatDate.format(new Date(item.published_at));
    const meta = `<p class="news-meta"><time datetime="${escape(item.published_at)}">${escape(date)}</time>${englishOnly ? `<span class="news-language">${text.english}</span>` : ""}</p>`;
    const titleLanguage = englishOnly ? ' lang="en"' : "";

    if (featured) return `<article class="news-featured">
      <div class="news-kicker"><span>${text.latest}</span>${meta}</div>
      <h2><a href="${href}"${titleLanguage}>${escape(title)}</a></h2>
      ${tags ? `<div class="news-topics">${tags}</div>` : ""}
      <a class="news-read" href="${href}" aria-label="${text.read} · ${escape(title)}">${text.read}<span aria-hidden="true">↗</span></a>
    </article>`;

    return `<li><article class="news-item">
      <h3><a href="${href}"${titleLanguage}>${escape(title)}</a></h3>
      ${meta}
      ${tags ? `<div class="news-topics">${tags}</div>` : ""}
    </article></li>`;
  }

  const [latest, ...earlier] = items;
  const body = `<section class="news-feed" aria-label="${text.title}">
    <div class="news-source"><span>${text.source}</span><a href="${archive}">${text.archive}<span aria-hidden="true"> ↗</span></a></div>
    ${latest ? article(latest, true) : `<p class="empty">${text.empty}</p>`}
    ${earlier.length ? `<section class="news-recent" aria-labelledby="news-recent-heading">
      <h2 id="news-recent-heading">${text.earlier}</h2>
      <ol class="news-list">${earlier.map((item) => article(item, false)).join("")}</ol>
    </section>` : ""}
  </section>`;

  return {
    title: text.title,
    description: text.description,
    markup: `<header class="page-head"><div><h1>${text.title}</h1><p>${text.description}</p></div></header>${body}`,
  };
}
