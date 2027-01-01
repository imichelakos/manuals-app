/**
 * Αποθήκευση των «Πρόσφατα διαγραμμένων» (domain/trash): μία κρυπτογραφημένη τιμή ανά εγγραφή στο συρτάρι meta, ώστε να
 * μην αλλάξει η έκδοση της βάσης (παλιότερο build ανοίγει κανονικά τα δεδομένα). Μόνο το data/records γράφει εδώ, μέσα στη
 * σειρά των δικών του αλλαγών· εκείνο φροντίζει και τα αρχεία των εγγραφών.
 */
import { parseTrash, type TrashEntry } from '@/domain/trash';
import * as idb from './idb';
import { isSealed, openItem, sealItem, type SealedItem } from './codec';
import { vaultKey } from './vault';

const PREFIX = 'trash:';
let entries: TrashEntry[] = [];

/** Νεότερες διαγραφές πρώτα. Νέος πίνακας σε κάθε αλλαγή (για useSyncExternalStore). */
export const trashEntries = (): TrashEntry[] => entries;
const set = (next: TrashEntry[]) => { entries = [...next].sort((a, b) => b.deletedAt - a.deletedAt); };

/** Διαβάζει ό,τι υπάρχει. false: κάποια καταχώριση δεν άνοιξε, άρα δεν ξέρουμε ποια αρχεία χρησιμοποιεί. */
export async function loadTrash(): Promise<boolean> {
  const found: TrashEntry[] = [];
  let ok = true;
  for (const key of (await idb.allKeys('meta')).filter((k) => k.startsWith(PREFIX))) {
    const raw = await idb.getOne<unknown>('meta', key);
    const e = isSealed(raw) ? parseTrash(await openItem(vaultKey(), raw as SealedItem).catch(() => null)) : null;
    if (e) found.push(e); else ok = false;
  }
  set(found);
  return ok;
}

export async function addTrash(e: TrashEntry): Promise<void> {
  const key = PREFIX + e.record.id;
  await idb.write('meta', { put: [{ key, value: await sealItem(vaultKey(), key, e) }] });
  set([...entries.filter((x) => x.record.id !== e.record.id), e]);
}

export async function dropTrash(ids: ReadonlySet<string>): Promise<void> {
  const gone = entries.filter((e) => ids.has(e.record.id));
  if (!gone.length) return;
  await idb.write('meta', { del: gone.map((e) => PREFIX + e.record.id) });
  set(entries.filter((e) => !ids.has(e.record.id)));
}

/** Μετά από «Διαγραφή όλων»: το συρτάρι έχει ήδη αδειάσει. */
export const forgetTrash = (): void => set([]);
