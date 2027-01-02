/**
 * Επεξεργασία εικόνας στη συσκευή: σμίκρυνση + JPEG (για αποθήκευση και OCR) και μικρογραφία (για τη λίστα).
 * Φόρτωση μέσω <img>: ο browser εφαρμόζει μόνος του τον προσανατολισμό EXIF της φωτογραφίας.
 */
import { flatSize, project, projection, type Corners, type Crop } from '@/domain/crop';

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

/** Ό,τι είναι μέσα στις γωνίες, ισιωμένο σε ορθογώνιο και έτοιμο για αποθήκευση. */
export async function cropImage(blob: Blob, crop: Crop): Promise<Omit<Prepared, 'canvas'>> {
  const flat = flatten(pixelsOf(await drawTurned(blob, crop.turn, 2000)), crop.corners, 2000), k = Math.min(1, 320 / Math.max(flat.width, flat.height));
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(flat.width * k)); small.height = Math.max(1, Math.round(flat.height * k));
  small.getContext('2d')!.drawImage(flat, 0, 0, small.width, small.height);
  return { full: await toBlob(flat, 0.85), thumb: await toBlob(small, 0.7) };
}

/** Εικόνα μαζί με τα pixel της: διαβάζονται μία φορά, για όσες φορές ισιώσει. */
export interface Pixels { canvas: HTMLCanvasElement; width: number; height: number; data: Uint8ClampedArray }
export const pixelsOf = (canvas: HTMLCanvasElement): Pixels =>
  ({ canvas, width: canvas.width, height: canvas.height, data: canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data });

/** Το περιεχόμενο των γωνιών ως ορθογώνιο, με μεγάλη πλευρά ≤ maxSide. */
export function flatten(src: Pixels, corners: Corners, maxSide: number): HTMLCanvasElement {
  const size = flatSize(corners, src.width, src.height), k = Math.min(1, maxSide / Math.max(size.w, size.h));
  const out = document.createElement('canvas'), w = (out.width = Math.max(1, Math.round(size.w * k))), h = (out.height = Math.max(1, Math.round(size.h * k)));
  const to = out.getContext('2d')!, [a, b, c, d] = corners;
  if (a.y === b.y && c.y === d.y && a.x === d.x && b.x === c.x) { // ορθογώνιο: απλή αντιγραφή, χωρίς δειγματοληψία
    to.drawImage(src.canvas, a.x * src.width, a.y * src.height, (b.x - a.x) * src.width, (d.y - a.y) * src.height, 0, 0, w, h);
    return out;
  }
  const from = src.data, image = to.createImageData(w, h), px = image.data, m = projection(corners);
  const maxX = src.width - 1, maxY = src.height - 1;
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const p = project(m, (x + 0.5) / w, (y + 0.5) / h);
      const fx = Math.min(maxX, Math.max(0, p.x * src.width - 0.5)), fy = Math.min(maxY, Math.max(0, p.y * src.height - 0.5));
      const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const i = (y0 * src.width + x0) * 4, right = x0 < maxX ? 4 : 0, below = y0 < maxY ? src.width * 4 : 0;
      for (let ch = 0; ch < 3; ch++) {
        const top = from[i + ch]! * (1 - tx) + from[i + right + ch]! * tx, bottom = from[i + below + ch]! * (1 - tx) + from[i + below + right + ch]! * tx;
        px[o + ch] = top * (1 - ty) + bottom * ty;
      }
      px[o + 3] = 255;
    }
  }
  to.putImageData(image, 0, 0);
  return out;
}
