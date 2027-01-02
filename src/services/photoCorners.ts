/** Αυτόματη εύρεση των γωνιών ενός αντικειμένου (ios/App/App/PhotoCornersPlugin.swift, Vision της Apple, στη συσκευή). */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { z } from 'zod';
import { isUsable, type Corners } from '@/domain/crop';
import { toBase64 } from './base64';
import { drawTurned } from './image';

interface PhotoCornersPlugin { find(o: { image: string }): Promise<{ corners: unknown }> }
// τα plugins του Capacitor είναι Proxy που «απαντούν» και σε `then`: δηλώνονται στο επίπεδο του module, όχι μέσα σε Promise
const PhotoCorners = registerPlugin<PhotoCornersPlugin>('PhotoCorners');
export const photoCornersAvailable = Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('PhotoCorners');

const unit = z.number().min(0).max(1), point = z.object({ x: unit, y: unit }), schema = z.tuple([point, point, point, point]);

/** Οι γωνίες πάνω στη φωτογραφία γυρισμένη κατά `turn`· null όταν δεν βρέθηκαν με βεβαιότητα. */
export async function findCorners(photo: Blob, turn: number): Promise<Corners | null> {
  if (!photoCornersAvailable) return null;
  const canvas = await drawTurned(photo, turn, 1200);
  const jpeg = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('canvas'))), 'image/jpeg', 0.85));
  const found = schema.safeParse((await PhotoCorners.find({ image: await toBase64(jpeg) })).corners);
  return found.success && isUsable(found.data) ? found.data : null;
}
