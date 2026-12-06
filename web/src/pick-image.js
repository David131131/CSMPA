const size = 1080;
const edge = 60;
const tileWidth = 180;
const tileGap = 15;

const ink = "#fcf1df";
const muted = "#d5c5b8";
const gold = "#ffcf83";
const accents = { unbeaten: "#f7ce8e", advance: "#b7dfbf", winless: "#f3afac" };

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

export async function pickImage({ event, stage, heading, replay, probability, chanceLabel, score, groups, backdrop, emptyLabel, signature }) {
  const [skyline, stickerRows] = await Promise.all([
    loadImage(backdrop),
    Promise.all(groups.map(({ slots }) => Promise.all(slots.map((slot) => loadImage(slot?.art))))),
    document.fonts.ready,
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not draw the Pick’Em image.");

  const style = getComputedStyle(document.documentElement);
  const bodyFont = style.getPropertyValue("--body-font").trim();
  const displayFont = style.getPropertyValue("--display").trim();

  function text(value, x, y, { size, color = ink, weight = 600, font = bodyFont, align = "left", width }) {
    context.fillStyle = color;
    context.font = `${weight} ${size}px ${font}`;
    context.textAlign = align;
    context.textBaseline = "alphabetic";
    context.fillText(value, x, y, width || canvas.width);
  }

  function box(x, y, width, height, radius, fill, outline) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = outline;
    context.stroke();
  }

  const background = context.createLinearGradient(0, 0, size, size);
  background.addColorStop(0, "#2f2325");
  background.addColorStop(1, "#151719");
  context.fillStyle = background;
  context.fillRect(0, 0, size, size);
  if (skyline) {
    const height = 330;
    const sourceHeight = Math.min(skyline.height, skyline.width * height / size);
    context.globalAlpha = 0.72;
    context.drawImage(skyline, 0, (skyline.height - sourceHeight) / 2, skyline.width, sourceHeight, 0, 0, size, height);
    context.globalAlpha = 1;
    const shadow = context.createLinearGradient(0, 0, size, height);
    shadow.addColorStop(0, "#1b151c");
    shadow.addColorStop(0.64, "#251b22bd");
    shadow.addColorStop(1, "#31242a42");
    context.fillStyle = shadow;
    context.fillRect(0, 0, size, height);
    const fade = context.createLinearGradient(0, 130, 0, height);
    fade.addColorStop(0, "#2b212200");
    fade.addColorStop(1, "#292022");
    context.fillStyle = fade;
    context.fillRect(0, 130, size, height - 130);
  }

  context.fillStyle = gold;
  context.fillRect(edge, 62, 22, 3);
  text(heading, edge + 35, 72, { size: 27, color: gold });
  text(event, edge, 147, { size: 68, weight: 700, font: displayFont, width: size - 2 * edge });
  text(replay ? stage + " · " + replay : stage, edge, 197, { size: 30, color: muted, width: size - 2 * edge });

  box(edge, 236, size - 2 * edge, 148, 20, "#211b20", "#6d554b");
  context.fillStyle = "#56434a";
  context.fillRect(650, 259, 1, 102);
  text(probability, 88, 323, { size: 78, weight: 700, font: displayFont, color: gold });
  text(chanceLabel, 88, 359, { size: 25, color: muted, width: 540 });
  text(score.value, 990, 318, { size: 59, weight: 700, font: displayFont, align: "right" });
  text(score.label, 990, 357, { size: 23, color: muted, align: "right", width: 305 });

  let column = 0;
  for (const [index, group] of groups.entries()) {
    const columns = group.slots.length / 2;
    const xStart = edge + column * (tileWidth + tileGap);
    const groupWidth = columns * (tileWidth + tileGap) - tileGap;
    const tint = accents[group.key];
    text(group.record, xStart, 454, { size: 42, weight: 700, font: displayFont, color: tint });
    text(group.label, xStart + groupWidth, 454, { size: 21, color: muted, align: "right", width: groupWidth - 75 });
    context.fillStyle = tint;
    context.fillRect(xStart, 472, groupWidth, 2);

    for (const [slotIndex, slot] of group.slots.entries()) {
      const x = xStart + (slotIndex % columns) * (tileWidth + tileGap);
      const y = 494 + Math.floor(slotIndex / columns) * 202;
      const center = x + tileWidth / 2;
      box(x, y, tileWidth, 182, 15, slot ? "#32292b" : "#252125", "#5c4c50");
      if (!slot) {
        context.save();
        context.setLineDash([6, 6]);
        box(center - 26, y + 43, 52, 52, 11, "#252125", "#77696e");
        context.restore();
        text("–", center, y + 79, { size: 30, color: muted, align: "center" });
        text(emptyLabel, center, y + 132, { size: 22, color: muted, align: "center" });
        continue;
      }
      const sticker = stickerRows[index][slotIndex];
      if (sticker) {
        const scale = Math.min(101 / sticker.width, 88 / sticker.height);
        const width = sticker.width * scale;
        const height = sticker.height * scale;
        context.drawImage(sticker, center - width / 2, y + 61 - height / 2, width, height);
      }
      text(slot.name, center, sticker ? y + 133 : y + 102, { size: 25, align: "center", width: tileWidth - 20 });
      text(slot.chance, center, sticker ? y + 162 : y + 139, { size: 21, color: tint, align: "center" });
    }
    column += columns;
  }

  context.fillStyle = "#5c4c50";
  context.fillRect(edge, 948, size - 2 * edge, 1);
  text("CSMPA.CN", edge, 1009, { size: 31, weight: 700, font: displayFont, color: gold });
  text(signature, size - edge, 1007, { size: 18, color: muted, align: "right" });

  return new Promise((resolve, reject) => canvas.toBlob((file) => {
    if (file) resolve(file);
    else reject(new Error("Could not encode the Pick’Em image."));
  }, "image/png"));
}
