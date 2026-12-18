import { art } from "./pick-assets.js";
import { loadImage, png } from "./pick-canvas.js";
import { t } from "./i18n.js";

const width = 1440;
const height = 930;
const gold = "#ffda95";
const muted = "#d9c2a8";
const ink = "#fff4e4";

export async function playoffImage(board, view) {
  const ids = Object.keys(board.teams).map(Number);
  const [skyline, emblem, teamImages] = await Promise.all([
    loadImage(art("skyline")), loadImage(art("pgl")),
    Promise.all(ids.map(async (id) => [id, await loadImage(art(id))])),
    document.fonts.ready,
  ]);
  const stickers = new Map(teamImages);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the playoff bracket.");
  const style = getComputedStyle(document.documentElement);
  const font = style.getPropertyValue("--body-font").trim();
  const display = style.getPropertyValue("--display").trim();

  function text(value, x, y, size, { color = ink, align = "left", family = font, max = width } = {}) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = `${family === display ? 700 : 600} ${size}px ${family}`;
    ctx.fillText(value, x, y, max);
  }
  function fill(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function image(blob, x, y, w, h) {
    if (!blob) return;
    const scale = Math.min(w / blob.width, h / blob.height);
    const sw = blob.width * scale, sh = blob.height * scale;
    ctx.drawImage(blob, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
  }
  function panel({ x, y, w, h }, background, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fillStyle = background;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.stroke();
  }

  fill("#251b1c", 0, 0, width, height);
  if (skyline) {
    const crop = Math.min(skyline.height, skyline.width * 198 / width);
    ctx.drawImage(skyline, 0, (skyline.height - crop) * 0.56, skyline.width, crop, 0, 0, width, 198);
  }
  const shade = ctx.createLinearGradient(0, 0, 1050, 195);
  shade.addColorStop(0, "#191921ee");
  shade.addColorStop(1, "#21161c45");
  fill(shade, 0, 0, width, 198);
  image(emblem, 44, 37, 112, 116);
  text(t(board.event).toLocaleUpperCase(), 181, 64, 23, { color: gold });
  text(t(view.showResults ? "Final bracket" : "Major Pick’Em").toLocaleUpperCase() + " · " + t("Playoffs"), 181, 142, 66, { family: display, max: 1190 });

  fill("#362722", 0, 198, width, 102);
  text(view.all, 42, 267, 58, { family: display, color: gold, max: 170 });
  text(view.totalLabel, 229, 256, 23, { max: 430 });
  for (const [index, [label, value]] of view.metrics.entries()) {
    const x = 709 + index * 230;
    text(value, x, 247, 28, { color: gold });
    text(label, x, 274, 18, { color: muted });
  }

  for (let x = 0; x < width; x += 36) fill("#e0b08312", x, 300, 1, 570);
  for (let y = 300; y < 870; y += 36) fill("#e0b08312", 0, y, width, 1);
  const layout = [
    { x: 42, w: 334, top: 357, gap: 123 },
    { x: 426, w: 296, top: 418.5, gap: 246 },
    { x: 772, w: 290, top: 541.5, gap: 0 },
  ];
  const entries = view.rounds.flatMap((round, index) => {
    const column = layout[index];
    text(round.name, column.x, 336, 24, { color: muted, family: display });
    return round.matches.map((match, i) => ({ ...match, x: column.x, y: column.top + i * column.gap, w: column.w, h: 110 }));
  });
  const champion = { x: 1112, y: 491, w: 286, h: 211 };
  for (const [from, to] of [[0, 4], [1, 4], [2, 5], [3, 5], [4, 6], [5, 6], [6, 7]]) {
    const a = entries[from], b = entries[to] ?? champion;
    const start = a.x + a.w, mid = (start + b.x) / 2;
    ctx.beginPath();
    ctx.moveTo(start, a.y + a.h / 2);
    ctx.lineTo(mid, a.y + a.h / 2);
    ctx.lineTo(mid, b.y + b.h / 2);
    ctx.lineTo(b.x, b.y + b.h / 2);
    ctx.strokeStyle = "#b6946a";
    ctx.stroke();
  }
  for (const entry of entries) {
    const { x, y, w } = entry;
    panel(entry, "#3a2b26", "#81644f");
    text(`BO${entry.bo} · ${entry.date}`, x + 12, y + 20, 15, { color: muted, max: w - 24 });
    for (const [index, team] of entry.teams.entries()) {
      const top = y + 26 + index * 40;
      fill(team.selected ? "#84683c67" : "#0001", x + 1, top, w - 2, 39);
      if (team.selected) fill(gold, x + 1, top, 3, 39);
      image(stickers.get(team.id), x + 12, top + 3, 34, 32);
      text(team.name, x + 52, top + 25, 18, { color: team.selected ? gold : ink, max: w - 126 });
      text(team.chance, x + w - 13, top + 25, 16, { align: "right", color: gold });
    }
  }
  text(view.championLabel, champion.x, 336, 24, { color: muted, family: display });
  panel(champion, "#3d2b21", "#ad8755");
  const middle = champion.x + champion.w / 2;
  image(stickers.get(view.champion?.id), middle - 52, champion.y + 16, 104, 104);
  text(view.champion?.name ?? t("Pick the final winner"), middle, champion.y + 153, 30, { color: gold, align: "center", family: display, max: champion.w - 30 });
  if (view.champion && !view.showResults) text(t("Pre-playoff title chance: {chance}", { chance: view.champion.chance }), middle, champion.y + 181, 16, { color: muted, align: "center", max: champion.w - 28 });
  fill("#3c2c27", 0, 870, width, 1);
  text("CSMPA.CN", 42, 909, 26, { color: gold, family: display });
  text(t("Counter-Strike match predictions and analysis"), 1398, 907, 16, { color: muted, align: "right" });
  return view.recap ? canvas : png(canvas);
}
