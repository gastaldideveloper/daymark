const MAX_SIDE = 1600;
const TARGET_BYTES = 200_000;

async function readImage(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

const toJpeg = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("immagine non convertibile"))), "image/jpeg", quality);
});

export function drawScaled(image, width, height, { background = "#fff", radius = 0 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (radius) { ctx.beginPath(); ctx.roundRect(0, 0, canvas.width, canvas.height, radius); ctx.clip(); }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Riduce la foto scelta e la restituisce come JPEG in base64.
 * Ridisegnarla elimina anche i dati nascosti, compresa la posizione GPS.
 */
export async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await readImage(url);
    let blob;
    for (const [side, quality] of [[MAX_SIDE, 0.82], [MAX_SIDE, 0.7], [1280, 0.7], [1024, 0.65], [800, 0.6]]) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      blob = await toJpeg(drawScaled(image, image.naturalWidth * scale, image.naturalHeight * scale), quality);
      if (blob.size <= TARGET_BYTES) break;
    }
    return await toBase64(blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto di una giornata pronta per il PDF: più piccola e con gli angoli arrotondati sul colore della pagina. */
export async function photoForPdf(date, background) {
  const res = await fetch(`/api/photo/${date}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  try {
    const image = await readImage(url);
    const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = drawScaled(image, image.naturalWidth * scale, image.naturalHeight * scale, { background, radius: 26 });
    return await (await toJpeg(canvas, 0.78)).arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}
