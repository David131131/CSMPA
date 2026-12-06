export async function loadImage(source) {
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

export function png(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((file) => {
    if (file) resolve(file);
    else reject(new Error("Could not encode the Pick’Em image."));
  }, "image/png"));
}
