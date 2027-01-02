/**
 * Όρια φωτογραφίας: περιστροφή ανά τέταρτο και τέσσερις ανεξάρτητες γωνίες, σε κλάσματα (0–1) της περιστραμμένης εικόνας. Ό,τι
 * είναι μέσα στις γωνίες γίνεται ορθογώνιο: μια φωτογραφία από λοξή θέση ισιώνει. Καθαρή γεωμετρία· τα pixel στο services/image.
 */
import { z } from 'zod';

const unit = z.number().min(0).max(1);
const point = z.object({ x: unit, y: unit });
export type Point = z.infer<typeof point>;
/** πάνω αριστερά, πάνω δεξιά, κάτω δεξιά, κάτω αριστερά */
export type Corners = [Point, Point, Point, Point];
const turn = z.number().int().min(0).max(3);
const boxCorners = (x: number, y: number, w: number, h: number): Corners => [{ x, y }, { x: Math.min(1, x + w), y }, { x: Math.min(1, x + w), y: Math.min(1, y + h) }, { x, y: Math.min(1, y + h) }];

export const cropSchema = z.union([
  z.object({ /** τέταρτα δεξιόστροφα */ turn, corners: z.tuple([point, point, point, point]) }),
  // η πρώτη μορφή (1/1/2027): ορθογώνιο
  z.object({ turn, x: unit, y: unit, w: unit, h: unit }).transform((r) => ({ turn: r.turn, corners: boxCorners(r.x, r.y, r.w, r.h) })),
]);
export interface Crop { turn: number; corners: Corners }

export const WHOLE: Crop = { turn: 0, corners: boxCorners(0, 0, 1, 1) };
export const isWhole = (c: Crop): boolean => c.turn === 0 && c.corners.every((p, i) => Math.abs(p.x - WHOLE.corners[i]!.x) < 0.005 && Math.abs(p.y - WHOLE.corners[i]!.y) < 0.005);

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const tidy = (n: number) => clamp(Math.round(n * 1e4) / 1e4, 0, 1);
const at = (x: number, y: number): Point => ({ x: tidy(x), y: tidy(y) });
/** μικρότερη πλευρά, ως κλάσμα: πιο κάτω οι γωνίες δεν πιάνονται χωριστά */
const MIN_SIDE = 0.08;

/** Κυρτό τετράπλευρο με τη σωστή σειρά γωνιών: αλλιώς δεν γίνεται ορθογώνιο. */
export const isUsable = (c: Corners): boolean => c.every((p, i) => {
  const a = c[(i + 1) % 4]!, b = c[(i + 2) % 4]!;
  return Math.hypot(a.x - p.x, a.y - p.y) >= MIN_SIDE && (a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x) > 0.002;
});

/** Νέα θέση μιας γωνίας· null όταν το σχήμα θα διπλωνόταν ή θα γινόταν πολύ μικρό. */
export function dragCorner(c: Crop, i: number, dx: number, dy: number): Crop | null {
  const corners = c.corners.map((p, k) => (k === i ? at(p.x + dx, p.y + dy) : p)) as Corners;
  return isUsable(corners) ? { ...c, corners } : null;
}
export function moveCrop(c: Crop, dx: number, dy: number): Crop {
  const xs = c.corners.map((p) => p.x), ys = c.corners.map((p) => p.y);
  const mx = clamp(dx, -Math.min(...xs), 1 - Math.max(...xs)), my = clamp(dy, -Math.min(...ys), 1 - Math.max(...ys));
  return { ...c, corners: c.corners.map((p) => at(p.x + mx, p.y + my)) as Corners };
}
/** Ένα τέταρτο δεξιά· οι γωνίες μένουν πάνω στο ίδιο κομμάτι της εικόνας. */
export function turnRight(c: Crop): Crop {
  const [tl, tr, br, bl] = c.corners;
  return { turn: (c.turn + 1) % 4, corners: [bl, tl, tr, br].map((p) => at(1 - p.y, p.x)) as Corners };
}

/** Πίνακας προβολής 3×3 (ανά γραμμή, τελευταίο στοιχείο 1): από το μοναδιαίο τετράγωνο στις γωνίες. */
export type Projection = [number, number, number, number, number, number, number, number];
export function projection([p0, p1, p2, p3]: Corners): Projection {
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  const dx1 = p1.x - p2.x, dy1 = p1.y - p2.y, dx2 = p3.x - p2.x, dy2 = p3.y - p2.y, den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h];
}
export function project(m: Projection, u: number, v: number): Point {
  const w = m[6] * u + m[7] * v + 1;
  return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w };
}

/**
 * Διαστάσεις του ισιωμένου ορθογωνίου, σε pixel. Από λοξή θέση οι πλευρές φαίνονται κοντύτερες: η αναλογία βγαίνει από την προοπτική,
 * με την παραδοχή ότι το κέντρο της φωτογραφίας είναι ο άξονας του φακού (Zhang & He, «Whiteboard Scanning and Image Enhancement»).
 * Όταν η προοπτική είναι αμελητέα ή δίνει κάτι αφύσικο, μετρούν οι πλευρές όπως φαίνονται.
 */
export function flatSize(corners: Corners, width: number, height: number): { w: number; h: number } {
  const px = corners.map((p) => ({ x: p.x * width - width / 2, y: p.y * height - height / 2 })) as Corners;
  const side = (a: number, b: number) => Math.hypot(px[a]!.x - px[b]!.x, px[a]!.y - px[b]!.y);
  const w = Math.max(side(0, 1), side(3, 2)), h = Math.max(side(0, 3), side(1, 2));
  const [a, b, , d, e, , g, k] = projection(px);
  // οι δύο διευθύνσεις του ορθογωνίου είναι κάθετες στον χώρο: από εκεί βγαίνει η εστιακή απόσταση (f²)
  const f2 = -(a * b + d * e) / (g * k);
  if (!Number.isFinite(f2) || Math.abs(g * k) < 1e-4 || f2 <= 0) return { w, h };
  const ratio = Math.sqrt((a * a + d * d + g * g * f2) / (b * b + e * e + k * k * f2)), seen = w / h;
  if (!(ratio > seen / 2 && ratio < seen * 2)) return { w, h };
  return ratio > seen ? { w: h * ratio, h } : { w, h: w / ratio };
}
