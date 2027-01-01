/**
 * «Πρόσφατα διαγραμμένα»: ό,τι σβήνει ο χρήστης κρατιέται KEEP_DAYS ημέρες, για να μπορεί να επιστρέψει.
 * Η διαγραφή ισχύει αμέσως παντού (ταφόπλακα στις εγγραφές, βλ. domain/merge)· εδώ μένει μόνο το περιεχόμενο που είχε η
 * εγγραφή, στη συσκευή όπου έγινε η διαγραφή. Δεν μπαίνει σε αντίγραφο ασφαλείας και δεν συγχρονίζεται.
 */
import { parseRecord, type LibraryRecord } from './records';

export const KEEP_DAYS = 30;
const DAY = 86_400_000;

export interface TrashEntry { deletedAt: number; record: LibraryRecord }

export const isExpired = (e: TrashEntry, now: number): boolean => now - e.deletedAt >= KEEP_DAYS * DAY;
/** Ημέρες που απομένουν, από 1 (τελευταία) έως KEEP_DAYS· ρολόι που γύρισε πίσω δεν δίνει περισσότερες. */
export const daysLeft = (e: TrashEntry, now: number): number => Math.min(KEEP_DAYS, Math.max(1, Math.ceil(KEEP_DAYS - (now - e.deletedAt) / DAY)));

/** Έλεγχος καταχώρισης που διαβάστηκε από τον δίσκο. null: άκυρη. */
export function parseTrash(raw: unknown): TrashEntry | null {
  const v = raw as { deletedAt?: unknown; record?: unknown } | null;
  if (!v || typeof v !== 'object' || typeof v.deletedAt !== 'number' || !Number.isFinite(v.deletedAt)) return null;
  const record = parseRecord(v.record);
  return record && !record.deleted ? { deletedAt: v.deletedAt, record } : null;
}
