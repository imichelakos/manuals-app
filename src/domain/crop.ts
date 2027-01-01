/** Όρια φωτογραφίας: περιστροφή ανά τέταρτο και ορθογώνιο σε κλάσματα (0–1) της περιστραμμένης εικόνας. Καθαρή γεωμετρία. */
import { z } from 'zod';

const unit = z.number().min(0).max(1);
export const cropSchema = z.object({
  /** τέταρτα δεξιόστροφα */
  turn: z.number().int().min(0).max(3),
  x: unit, y: unit, w: unit, h: unit,
});
export type Crop = z.infer<typeof cropSchema>;
export type Corner = 'nw' | 'ne' | 'sw' | 'se';

export const WHOLE: Crop = { turn: 0, x: 0, y: 0, w: 1, h: 1 };
/** μικρότερο πλαίσιο, ως κλάσμα της πλευράς: πιο κάτω οι γωνίες δεν πιάνονται χωριστά */
export const MIN_SIDE = 0.1;
export const isWhole = (c: Crop): boolean => c.turn === 0 && c.w > 0.995 && c.h > 0.995;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** χωρίς ουρές πράξεων (0,30000000000000004) που θα ξεπερνούσαν το 1 */
const tidy = (c: Crop): Crop => { const r = (n: number) => Math.round(n * 1e4) / 1e4; const x = r(c.x), y = r(c.y); return { turn: c.turn, x, y, w: Math.min(r(c.w), r(1 - x)), h: Math.min(r(c.h), r(1 - y)) }; };

export const moveCrop = (c: Crop, dx: number, dy: number): Crop => tidy({ ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) });
/** Σύρσιμο γωνίας: η απέναντι μένει στη θέση της. */
export function dragCorner(c: Crop, corner: Corner, dx: number, dy: number): Crop {
  const right = c.x + c.w, bottom = c.y + c.h;
  const x = corner[1] === 'w' ? clamp(c.x + dx, 0, right - MIN_SIDE) : c.x, r = corner[1] === 'e' ? clamp(right + dx, c.x + MIN_SIDE, 1) : right;
  const y = corner[0] === 'n' ? clamp(c.y + dy, 0, bottom - MIN_SIDE) : c.y, b = corner[0] === 's' ? clamp(bottom + dy, c.y + MIN_SIDE, 1) : bottom;
  return tidy({ ...c, x, y, w: r - x, h: b - y });
}
/** Ένα τέταρτο δεξιά· το πλαίσιο μένει πάνω στο ίδιο κομμάτι της εικόνας. */
export const turnRight = (c: Crop): Crop => tidy({ turn: (c.turn + 1) % 4, x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w });
