/**
 * Έγγραφα που αποθήκευσε ο χρήστης από την Κοινοποίηση άλλης εφαρμογής (ios/App/ShareExtension) και περιμένουν στον κοινό
 * χώρο της συσκευής. Μόνο iPhone/iPad· αλλού η λίστα είναι πάντα κενή.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { z } from 'zod';

const base = { id: z.string().max(64), name: z.string().max(1000), addedAt: z.number() };
const entrySchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('file'), path: z.string(), mime: z.string().nullish(), size: z.number().nullish() }),
  z.object({ ...base, kind: z.literal('link'), url: z.string().max(2000) }),
]);
export type SharedEntry = z.infer<typeof entrySchema>;
export type SharedFile = Extract<SharedEntry, { kind: 'file' }>;
export type SharedLink = Extract<SharedEntry, { kind: 'link' }>;

interface SharedInboxPlugin {
  list(): Promise<{ entries: unknown[] }>;
  remove(o: { id: string }): Promise<void>;
  clear(): Promise<void>;
}
// τα plugins του Capacitor είναι Proxy που «απαντούν» και σε `then`: δηλώνονται στο επίπεδο του module, όχι μέσα σε Promise
const SharedInbox = registerPlugin<SharedInboxPlugin>('SharedInbox');
export const sharedInboxAvailable = Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('SharedInbox');

/** Ό,τι περιμένει, παλιότερα πρώτα· εγγραφές που δεν περνούν το σχήμα αγνοούνται. */
export async function listShared(): Promise<SharedEntry[]> {
  if (!sharedInboxAvailable) return [];
  const { entries } = await SharedInbox.list();
  return entries.flatMap((e) => { const p = entrySchema.safeParse(e); return p.success ? [p.data] : []; });
}

/** Το περιεχόμενο ενός αρχείου, διαβασμένο τοπικά (χωρίς base64 μέσα από τη γέφυρα). */
export async function readShared(e: SharedFile): Promise<File> {
  const r = await fetch(Capacitor.convertFileSrc(e.path));
  if (!r.ok) throw new Error('shared-file');
  return new File([await r.blob()], e.name, { type: e.mime ?? '' });
}

export async function removeShared(id: string): Promise<void> { if (sharedInboxAvailable) await SharedInbox.remove({ id }); }
/** «Διαγραφή όλων των δεδομένων»: σβήνει και όσα περιμένουν. */
export async function clearShared(): Promise<void> { if (sharedInboxAvailable) await SharedInbox.clear(); }
