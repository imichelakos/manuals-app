/**
 * Επεξεργασία εικόνας στη συσκευή: σμίκρυνση + JPEG (για αποθήκευση και OCR) και μικρογραφία (για τη λίστα).
 * Φόρτωση μέσω <img>: ο browser εφαρμόζει μόνος του τον προσανατολισμό EXIF της φωτογραφίας.
 */
import type { Crop } from '@/domain/crop';

const MAX_PIXELS = 80_000_000; // φωτογραφία πάνω από ~80 MP δεν αποκωδικοποιείται (προστασία μνήμης)

export class ImageError extends Error {}

async function load(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > MAX_PIXELS) throw new ImageError('size');
    return img;
  } catch (e) {
    throw e instanceof ImageError ? e : new ImageError('decode');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(img: HTMLImageElement, maxSide: number): HTMLCanvasElement {
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; // διαφανές PNG → λευκό φόντο στο JPEG
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

const toBlob = (c: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new ImageError('encode'))), 'image/jpeg', quality));

export interface Prepared { full: Blob; thumb: Blob; canvas: HTMLCanvasElement }

/** Εικόνα έτοιμη για αποθήκευση: JPEG με μεγάλη πλευρά ≤ 2000 px (αρκετό για OCR και ανάγνωση), + μικρογραφία 320 px. */
export async function prepareImage(blob: Blob): Promise<Prepared> {
  const img = await load(blob);
  const canvas = draw(img, 2000);
  return { canvas, full: await toBlob(canvas, 0.82), thumb: await toBlob(draw(img, 320), 0.7) };
}

/** Η εικόνα γυρισμένη κατά `turn` τέταρτα δεξιά, με μεγάλη πλευρά ≤ maxSide. */
export async function drawTurned(blob: Blob, turn: number, maxSide: number): Promise<HTMLCanvasElement> {
  const src = draw(await load(blob), maxSide), c = document.createElement('canvas'), side = turn % 2 === 1;
  c.width = side ? src.height : src.width;
  c.height = side ? src.width : src.height;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

/** Το κομμάτι της φωτογραφίας μέσα στα όρια, έτοιμο για αποθήκευση. */
export async function cropImage(blob: Blob, crop: Crop): Promise<Omit<Prepared, 'canvas'>> {
  const src = await drawTurned(blob, crop.turn, 2000);
  const w = Math.max(1, Math.round(crop.w * src.width)), h = Math.max(1, Math.round(crop.h * src.height));
  const cut = (maxSide: number) => {
    const k = Math.min(1, maxSide / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d')!.drawImage(src, crop.x * src.width, crop.y * src.height, w, h, 0, 0, c.width, c.height);
    return c;
  };
  return { full: await toBlob(cut(2000), 0.85), thumb: await toBlob(cut(320), 0.7) };
}
