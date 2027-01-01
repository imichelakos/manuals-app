/**
 * Χάρτης σπιτιού: μια απλή κάτοψη ανά όροφο, πάνω σε πλέγμα. Κάθε χώρος είναι ένα ορθογώνιο που δεν πέφτει πάνω σε άλλο,
 * και συνδέεται με τα προϊόντα και τις εργασίες με το ΟΝΟΜΑ του (Item.room): δεν υπάρχει δεύτερη λίστα χώρων. Τα «σημεία»
 * είναι όσα πρέπει να βρεθούν γρήγορα (διακόπτης νερού, ηλεκτρικός πίνακας).
 */
import { z } from 'zod';
import { attachmentSchema, idSchema, newId, short } from './model';
import { roomKey, roomNames, sameRoom } from './rooms';

export const COLS = 6;
export const MAX_ROWS = 40;

const placedSchema = z.object({
  name: short.min(1),
  x: z.number().int().min(0).max(COLS - 1),
  y: z.number().int().min(0).max(MAX_ROWS - 1),
  w: z.number().int().min(1).max(COLS),
  h: z.number().int().min(1).max(MAX_ROWS),
});
export type PlacedRoom = z.infer<typeof placedSchema>;
export type Rect = Omit<PlacedRoom, 'name'>;

const pointSchema = z.object({
  id: idSchema,
  name: short,
  /** χώρος όπου βρίσκεται· κενό: γενικά στον όροφο */
  room: short,
  note: z.string().max(2000),
  /** φωτογραφία του σημείου: id από τα `attachments` του ορόφου */
  photo: idSchema.optional(),
});
export type HomePoint = z.infer<typeof pointSchema>;

export const floorSchema = z.object({
  id: idSchema,
  type: z.literal('floor'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  name: short,
  rooms: z.array(placedSchema).max(200),
  points: z.array(pointSchema).max(200),
  attachments: z.array(attachmentSchema).max(200),
});
export type Floor = z.infer<typeof floorSchema>;

export const emptyFloor = (now: number = Date.now()): Floor =>
  ({ id: newId(), type: 'floor', createdAt: now, updatedAt: now, name: '', rooms: [], points: [], attachments: [] });

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r: Rect) => r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1 && r.x + r.w <= COLS && r.y + r.h <= MAX_ROWS;
/** Χωρά εκεί, χωρίς να πέφτει πάνω σε άλλον χώρο; */
export const canPlace = (rooms: PlacedRoom[], name: string, r: Rect): boolean => inside(r) && rooms.every((o) => o.name === name || !overlap(o, r));
/** Νέα θέση ή μέγεθος· αν δεν χωρά, οι χώροι μένουν όπως είναι. */
export const placeRoom = (rooms: PlacedRoom[], name: string, r: Rect): PlacedRoom[] =>
  canPlace(rooms, name, r) ? rooms.map((o) => (o.name === name ? { name, ...r } : o)) : rooms;

/** Προσθέτει χώρους στην πρώτη ελεύθερη θέση (γραμμή γραμμή). Χώρος που υπάρχει ήδη ή δεν χωρά πουθενά παραλείπεται. */
export function addRooms(rooms: PlacedRoom[], names: string[], size: { w: number; h: number } = { w: 3, h: 2 }): PlacedRoom[] {
  const out = [...rooms];
  for (const name of names) {
    if (!name || out.some((r) => sameRoom(r.name, name))) continue;
    search: for (let y = 0; y + size.h <= MAX_ROWS; y++) {
      for (let x = 0; x + size.w <= COLS; x++) {
        const r = { x, y, ...size };
        if (canPlace(out, name, r)) { out.push({ name, ...r }); break search; }
      }
    }
  }
  return out;
}
/** Γραμμές που χρειάζεται η κάτοψη. */
export const rowsOf = (rooms: PlacedRoom[]): number => rooms.reduce((n, r) => Math.max(n, r.y + r.h), 0);

/** Χώροι που χρησιμοποιούνται σε προϊόντα και δεν έχουν μπει σε κανέναν όροφο. */
export function unplacedRooms(used: string[], floors: Pick<Floor, 'rooms'>[]): string[] {
  const placed = new Set(floors.flatMap((f) => f.rooms.map((r) => roomKey(r.name))));
  return roomNames(used).filter((r) => !placed.has(roomKey(r)));
}
