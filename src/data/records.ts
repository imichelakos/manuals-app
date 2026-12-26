/**
 * Η αποθήκη των εγγραφών (domain/records): όλες στη μνήμη + μόνιμη αποθήκευση στο IndexedDB, κρυπτογραφημένες
 * (data/codec). Μοναδικό σημείο που τις αλλάζει: κάθε αλλαγή παίρνει νέο updatedAt (η βάση της συγχώνευσης και του
 * συγχρονισμού) και ειδοποιεί την οθόνη. Οι οθόνες δεν μιλούν εδώ αλλά στην όψη κάθε είδους (π.χ. data/library).
 * Οι αλλαγές εκτελούνται μία-μία (data/serial): η εγγραφή είναι ασύγχρονη, και μια δεύτερη αλλαγή που ξεκινούσε πριν
 * τελειώσει η πρώτη την έσβηνε (χανόταν π.χ. η σημείωση όταν άλλαζε αμέσως μετά ο χώρος — 25/12/2026).
 */
import { useSyncExternalStore } from 'react';
import { isItem, parseRecord, type LibraryRecord } from '@/domain/records';
import { mergeRecords as merge, referencedBlobs, type MergeResult } from '@/domain/merge';
import * as idb from './idb';
import { isSealed, openItem, sealItem, type SealedItem } from './codec';
import { destroyLocalData, vaultKey } from './vault';
import { blobStore } from './blobs';
import { serial } from './serial';
import { clearShared } from '@/services/sharedInbox';

let all: LibraryRecord[] = [];
/** υπάρχουν στον δίσκο εγγραφές που δεν διαβάστηκαν: άγνωστο ποια αρχεία χρησιμοποιούν, άρα κανένα καθάρισμα */
let unreadable = false;
const listeners = new Set<() => void>();

function set(next: LibraryRecord[]) { all = next; listeners.forEach((l) => l()); }
/** Ειδοποίηση σε κάθε αλλαγή, οποιουδήποτε είδους (π.χ. για να ξεκινήσει συγχρονισμός). */
export const onRecordsChange = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const allRecords = (): LibraryRecord[] => all;
/** Υπάρχει οτιδήποτε αποθηκευμένο, όποιου είδους; (εξαγωγή, διαγραφή όλων) */
const hasLive = () => all.some((r) => !r.deleted);
export const useHasRecords = (): boolean => useSyncExternalStore(onRecordsChange, hasLive);

/** Όψη ενός μέρους των εγγραφών για useSyncExternalStore: ο ίδιος πίνακας όσο δεν αλλάζει κάποιο από τα μέλη του. */
export function recordView<T extends LibraryRecord>(match: (r: LibraryRecord) => r is T, o: { deleted: boolean }): () => T[] {
  let source: LibraryRecord[] | null = null, value: T[] = [];
  return () => {
    if (source !== all) {
      source = all;
      const next = all.filter(match).filter((r) => o.deleted || !r.deleted);
      if (next.length !== value.length || next.some((r, i) => r !== value[i])) value = next;
    }
    return value;
  };
}

/** όλες οι αλλαγές περνούν από εδώ· κάθε μία διαβάζει την τρέχουσα εκδοχή όταν έρθει η σειρά της */
const inOrder = serial();
const seal = async (r: LibraryRecord) => ({ value: await sealItem(vaultKey(), r.id, r) });

/**
 * Φόρτωση από τον δίσκο (μία φορά, μετά το openVault, πριν εμφανιστεί η εφαρμογή). Εγγραφές που δεν ανοίγουν ή δεν
 * περνούν το σχήμα αγνοούνται. Παλιές απλές εγγραφές (από πριν την κρυπτογράφηση) ξαναγράφονται κρυπτογραφημένες.
 */
export async function loadRecords(): Promise<void> {
  const records: LibraryRecord[] = [], plain: LibraryRecord[] = [];
  let failed = false;
  for (const raw of await idb.getAll<unknown>('items')) {
    let value: unknown;
    try { value = isSealed(raw) ? await openItem(vaultKey(), raw as SealedItem) : raw; } catch { failed = true; continue; }
    const r = parseRecord(value);
    if (!r) { failed = true; continue; }
    records.push(r);
    if (!isSealed(raw)) plain.push(r);
  }
  unreadable = failed;
  if (plain.length) await idb.write('items', { put: await Promise.all(plain.map(seal)) });
  set(records);
}

/** Εγγραφή στον δίσκο και μετά στη μνήμη· μόνο μέσα από το inOrder. */
async function put<T extends LibraryRecord>(record: T): Promise<T> {
  const next = parseRecord({ ...record, updatedAt: Date.now() }) as T | null;
  if (!next) throw new Error('invalid record');
  await idb.write('items', { put: [await seal(next)] });
  set(all.some((r) => r.id === next.id) ? all.map((r) => (r.id === next.id ? next : r)) : [...all, next]);
  return next;
}

/** Αποθήκευση νέας ή αλλαγμένης εγγραφής. */
export const saveRecord = <T extends LibraryRecord>(record: T): Promise<T> => inOrder(() => put(record));

/** Αλλαγή υπάρχουσας: το `patch` παίρνει την τρέχουσα εκδοχή, με όσες αλλαγές προηγήθηκαν. `find`: η όψη του είδους. */
export const updateRecord = <T extends LibraryRecord>(find: () => T | undefined, patch: (cur: T) => T): Promise<T | undefined> => inOrder(async () => {
  const cur = find();
  return cur ? put(patch(cur)) : undefined;
});

/** Διαγραφή: η εγγραφή γίνεται η ταφόπλακα που δίνει το είδος της (χωρίς στοιχεία) και τα αρχεία της σβήνονται. */
export const deleteRecord = <T extends LibraryRecord>(find: () => T | undefined, tombstone: (cur: T) => T): Promise<void> => inOrder(async () => {
  const cur = find();
  if (!cur) return;
  await put({ ...tombstone(cur), id: cur.id, deleted: true });
  await blobStore.remove([...referencedBlobs([cur])]);
});

/** Συγχώνευση εισερχόμενων εγγραφών (αντίγραφο ασφαλείας / άλλη συσκευή) με τον κανόνα του domain/merge. */
export const mergeRecords = (incoming: LibraryRecord[]): Promise<MergeResult<LibraryRecord>> => inOrder(async () => {
  const before = new Set(all);
  const r = merge(all, incoming, isItem);
  await idb.write('items', { put: await Promise.all(r.records.filter((x) => !before.has(x)).map(seal)) });
  set(r.records);
  await pruneBlobs();
  return r;
});

/** Σβήνει αρχεία που δεν ανήκουν πια σε καμία εγγραφή (π.χ. μετά από συγχώνευση που έφερε διαγραφές). */
async function pruneBlobs(): Promise<void> {
  if (unreadable) return;
  const used = referencedBlobs(all);
  await blobStore.remove((await blobStore.keys()).filter((k) => !used.has(k)));
}

/** Διαγραφή ΟΛΩΝ των δεδομένων αυτής της συσκευής, μαζί με το κλειδί κρυπτογράφησης και όσα περιμένουν από την Κοινοποίηση. Μετά χρειάζεται επανεκκίνηση. */
export const wipeAll = (): Promise<void> => inOrder(async () => {
  await destroyLocalData();
  await clearShared().catch(() => {});
  set([]);
});
