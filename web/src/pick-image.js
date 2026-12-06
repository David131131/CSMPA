import { t } from "./i18n.js";

const width = 1440;
const height = 1000;
const ink = "#fff4e4";
const muted = "#d7bca0";
const gold = "#ffda95";
const line = "#d8b48b4d";

// Match the five rounds and the placement of the three groups on the original board.
const columns = [207, 464, 608, 752, 1034];
const nodes = {
  "0-0": { x: columns[0], y: 478, w: 233, h: 350 },
  "1-0": { x: columns[1], y: 535, w: 120, h: 70, series: 4 },
  "0-1": { x: columns[1], y: 725, w: 120, h: 70, series: 4 },
  "2-0": { x: columns[2], y: 476, w: 120, h: 70, series: 2 },
  "1-1": { x: columns[2], y: 633, w: 120, h: 70, series: 4 },
  "0-2": { x: columns[2], y: 790, w: 120, h: 70, series: 2 },
  unbeaten: { x: columns[3], y: 421, w: 256, h: 157, colors: ["#476042", "#283e31", "#b6d39380"] },
  "2-1": { x: columns[3], y: 592, w: 256, h: 62, series: 3 },
  "1-2": { x: columns[3], y: 668, w: 256, h: 62, series: 3 },
  winless: { x: columns[3], y: 744, w: 256, h: 157, colors: ["#743b49", "#452832", "#de9eaa80"] },
  advance: { x: columns[4], y: 463, w: 374, h: 270, colors: ["#305950", "#243b36", "#6a9c8290"] },
  "2-2": { x: columns[4], y: 790, w: 374, h: 62, series: 3 },
};

async function loadImage(source) {
  if (!source) return null;
  const image = new Image();
  image.src = source;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

export async function pickImage({
  event, stage, replay, probability, chanceLabel, score, groups,
  field, openingPairs, roundEdges, emblem, backdrop,
}) {
  const [skyline, logo, teamImages] = await Promise.all([
    loadImage(backdrop),
    loadImage(emblem),
    Promise.all(field.map(async (team) => [team.id, await loadImage(team.art)])),
    document.fonts.ready,
  ]);
  const stickers = new Map(teamImages);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not draw the Pick’Em image.");

  const style = getComputedStyle(document.documentElement);
  const bodyFont = style.getPropertyValue("--body-font").trim();
  const displayFont = style.getPropertyValue("--display").trim();
  const monoFont = style.getPropertyValue("--mono").trim();

  function text(value, x, y, { size, color = ink, weight = 600, font = bodyFont, align = "left", maxWidth = width }) {
    context.fillStyle = color;
    context.font = `${weight} ${size}px ${font}`;
    context.textAlign = align;
    context.textBaseline = "alphabetic";
    context.fillText(value, x, y, maxWidth);
  }

  function gradient(x1, y1, x2, y2, first, second) {
    const fill = context.createLinearGradient(x1, y1, x2, y2);
    fill.addColorStop(0, first);
    fill.addColorStop(1, second);
    return fill;
  }

  function fill(color, x, y, w, h) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }

  function panel({ x, y, w, h }, start, end, outline = line) {
    context.beginPath();
    context.roundRect(x, y, w, h, 6);
    context.fillStyle = gradient(x, y, x + w, y + h, start, end);
    context.fill();
    context.strokeStyle = outline;
    context.stroke();
  }

  function contain(image, x, y, w, h) {
    if (!image) return;
    const scale = Math.min(w / image.width, h / image.height);
    const sw = image.width * scale;
    const sh = image.height * scale;
    context.drawImage(image, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
  }

  const heroHeight = 196;
  fill("#261a22", 0, 0, width, heroHeight);
  if (skyline) {
    const sourceHeight = Math.min(skyline.height, skyline.width * heroHeight / width);
    const sourceTop = (skyline.height - sourceHeight) * 0.56;
    context.drawImage(skyline, 0, sourceTop, skyline.width, sourceHeight, 0, 0, width, heroHeight);
  }
  fill(gradient(0, 0, 1050, 0, "#191921ee", "#21161c12"), 0, 0, width, heroHeight);
  fill(gradient(0, 0, 0, heroHeight, "#21161c00", "#21161cbd"), 0, 0, width, heroHeight);
  contain(logo, 44, 37, 114, 122);
  const titleX = logo ? 185 : 52;
  text(event.toLocaleUpperCase(), titleX, 67, { size: 20, color: gold, font: monoFont, weight: 500, maxWidth: 990 });
  text(t("Major Pick’Em").toLocaleUpperCase(), titleX, 143, { size: 76, font: displayFont, weight: 700, maxWidth: 1050 });

  fill("#251e1c", 0, heroHeight, width, 110);
  fill(line, 0, heroHeight, width, 1);
  fill(line, 0, 305, width, 1);
  text(stage, 44, 253, { size: 32, color: gold, font: displayFont, weight: 700 });
  text(replay || t("Swiss · Best of 3"), 44, 280, { size: 16, color: muted, maxWidth: 365 });
  text(probability, 450, 263, { size: 54, color: gold, font: displayFont, weight: 700, maxWidth: 175 });
  text(chanceLabel, 648, 260, { size: 22, maxWidth: 455 });
  fill(line, 1134, 219, 1, 63);
  text(score.value, 1170, 261, { size: 41, font: displayFont, weight: 700 });
  text(score.label, 1171, 282, { size: 15, color: muted, maxWidth: 228 });

  fill(gradient(0, 306, width, 925, "#251e1c", "#2a201e"), 0, 306, width, 619);
  for (let x = 189; x < width; x += 38) fill("#efbc7911", x, 306, 1, 619);
  for (let y = 307; y < 925; y += 38) fill("#efbc790f", 190, y, width - 190, 1);
  fill("#221b1acc", 0, 306, 190, 619);
  fill(line, 188, 306, 1, 619);
  text(t("Team pool"), 32, 352, { size: 27, font: displayFont, weight: 700 });
  text(t("Swiss stage"), 207, 352, { size: 31, font: displayFont, weight: 700 });
  fill(line, 207, 368, 1201, 1);

  for (const [index, team] of field.entries()) {
    const center = 54 + (index % 2) * 80;
    const y = 374 + Math.floor(index / 2) * 67;
    contain(stickers.get(team.id), center - 28, y, 56, 49);
    text(team.name, center, y + 61, { size: 14, align: "center", maxWidth: 76 });
  }
  for (const [index, x] of columns.entries()) {
    text(t("Round {n}", { n: index + 1 }).toLocaleUpperCase(), x, 398, {
      size: 16, color: muted, font: monoFont, weight: 500,
    });
  }

  context.lineWidth = 2;
  for (const [from, win, loss] of roundEdges) {
    const a = nodes[from];
    for (const [target, color, dashed] of [[win, "#a9bd7cad", false], [loss, "#c6898594", true]]) {
      if (!target) continue;
      const b = nodes[target];
      context.strokeStyle = color;
      context.setLineDash(dashed ? [5, 4] : []);
      context.beginPath();
      if (from === "2-2") {
        const x = a.x + a.w / 2;
        context.moveTo(x, a.y);
        context.lineTo(x, b.y + b.h);
      } else {
        const x1 = a.x + a.w;
        const y1 = a.y + a.h / 2;
        const y2 = b.y + b.h / 2;
        const middle = (x1 + b.x) / 2;
        context.moveTo(x1, y1);
        context.bezierCurveTo(middle, y1, middle, y2, b.x, y2);
      }
      context.stroke();
    }
  }
  context.setLineDash([]);
  context.lineWidth = 1;

  const opener = nodes["0-0"];
  panel(opener, "#49352d", "#322725");
  text("0–0", opener.x + 16, opener.y + 34, { size: 26, color: muted, font: displayFont, weight: 700 });
  for (const [index, [first, second]] of openingPairs.entries()) {
    const y = opener.y + 65 + index * 37;
    const center = opener.x + opener.w / 2;
    fill("#e2bc9026", opener.x + 12, y - 23, opener.w - 24, 1);
    text(first, opener.x + 15, y, { size: 15, maxWidth: 84 });
    text(t("vs"), center, y, { size: 12, color: muted, align: "center" });
    text(second, opener.x + opener.w - 15, y, { size: 15, align: "right", maxWidth: 84 });
  }

  for (const [record, node] of Object.entries(nodes)) {
    if (!node.series) continue;
    const { x, y } = node;
    panel(node, "#49352d", "#322725");
    text(record.replace("-", "–"), x + 13, y + 27, { size: 25, font: displayFont, weight: 700 });
    text(t("{count} series", { count: node.series }), x + 13, y + 49, { size: 14, color: muted, font: monoFont, weight: 500 });
  }

  for (const group of groups) {
    const node = nodes[group.key];
    const { x, y, w } = node;
    panel(node, ...node.colors);
    text(group.record + "  " + group.label, x + w / 2, y + 28, { size: 24, align: "center", font: displayFont, weight: 700 });
    fill("#ffffff24", x, y + 40, w, 1);
    const count = group.key === "advance" ? 3 : 2;
    const gap = 5;
    const tileWidth = (w - gap * (count + 1)) / count;
    for (const [index, slot] of group.slots.entries()) {
      const left = x + gap + (index % count) * (tileWidth + gap);
      const top = y + 46 + Math.floor(index / count) * 111;
      const center = left + tileWidth / 2;
      panel({ x: left, y: top, w: tileWidth, h: 105 }, "#0002", "#0003", "#ffffff16");
      if (!slot) {
        text("＋", center, top + 53, { size: 30, color: muted, align: "center" });
        text(t("Empty slot"), center, top + 80, { size: 15, color: muted, align: "center", maxWidth: tileWidth - 12 });
        continue;
      }
      contain(stickers.get(slot.id), center - 38, top + 5, 76, 54);
      text(slot.name, center, top + 78, { size: 17, align: "center", maxWidth: tileWidth - 12 });
      text(slot.chance, center, top + 98, { size: 16, color: "#f2e5bb", align: "center", font: monoFont, weight: 500 });
    }
  }

  fill("#231b1a", 0, 925, width, 75);
  fill(line, 0, 925, width, 1);
  text("CSMPA.CN", 36, 973, { size: 30, color: gold, font: displayFont, weight: 700 });
  text(t("Counter-Strike match predictions and analysis"), width - 36, 971, { size: 17, color: muted, align: "right" });

  return new Promise((resolve, reject) => canvas.toBlob((file) => {
    if (file) resolve(file);
    else reject(new Error("Could not encode the Pick’Em image."));
  }, "image/png"));
}
