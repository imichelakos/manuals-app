/**
 * Η αποθήκη των εγγραφών (domain/records): όλες στη μνήμη + μόνιμη αποθήκευση στο IndexedDB, κρυπτογραφημένες
 * (data/codec). Μοναδικό σημείο που τις αλλάζει: κάθε αλλαγή παίρνει νέο updatedAt (η βάση της συγχώνευσης και του
 * συγχρονισμού) και ειδοποιεί την οθόνη. Οι οθόνες δεν μιλούν εδώ αλλά στην όψη κάθε είδους (π.χ. data/library).
 * Οι αλλαγές εκτελούνται μία-μία (data/serial): η εγγραφή είναι ασύγχρονη, και μια δεύτερη αλλαγή που ξεκινούσε πριν
 * τελειώσει η πρώτη την έσβηνε (χανόταν π.χ. η σημείωση όταν άλλαζε αμέσως μετά ο χώρος — 25/12/2026).
 */
import { useSyncExternalStore } from 'react';
import { isItem, parseRecord, type LibraryRecord } from '@/domain/records';
import { mergeRecords as merge, referencedBlobs, revive, type MergeResult } from '@/domain/merge';
import { isExpired, type TrashEntry } from '@/domain/trash';
import * as idb from './idb';
import { isSealed, openItem, sealItem, type SealedItem } from './codec';
import { destroyLocalData, vaultKey } from './vault';
import { blobStore } from './blobs';
import { orphansOf } from './freshBlobs';
import { serial } from './serial';
import { addTrash, dropTrash, forgetTrash, loadTrash, trashEntries } from './trash';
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
/** Τα «Πρόσφατα διαγραμμένα» αυτής της συσκευής, νεότερα πρώτα. */
export const useTrash = (): TrashEntry[] => useSyncExternalStore(onRecordsChange, trashEntries);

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
  unreadable = !(await loadTrash()) || failed;
  if (plain.length) await idb.write('items', { put: await Promise.all(plain.map(seal)) });
  set(records);
  await tidyTrash();
}

/** Εγγραφή στον δίσκο και μετά στη μνήμη· μόνο μέσα από το inOrder. */
async function put<T extends LibraryRecord>(record: T, updatedAt = Date.now()): Promise<T> {
  const next = parseRecord({ ...record, updatedAt }) as T | null;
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

/**
 * Διαγραφή: η εγγραφή γίνεται η ταφόπλακα που δίνει το είδος της (χωρίς στοιχεία)· το περιεχόμενο και τα αρχεία της μένουν
 * στα «Πρόσφατα διαγραμμένα». Πρώτα γράφεται εκεί: αν διακοπεί στη μέση, η εγγραφή είναι ακόμη ζωντανή και τίποτα δεν χάθηκε.
 */
export const deleteRecord = <T extends LibraryRecord>(find: () => T | undefined, tombstone: (cur: T) => T): Promise<void> => inOrder(async () => {
  const cur = find();
  if (!cur) return;
  await addTrash({ deletedAt: Date.now(), record: cur });
  await put({ ...tombstone(cur), id: cur.id, deleted: true });
  await tidyTrash();
});

/** Επαναφορά από τα «Πρόσφατα διαγραμμένα», ως νέα αλλαγή (επιστρέφει και στις άλλες συσκευές). false: δεν υπάρχει πια εκεί. */
export const restoreRecord = (id: string): Promise<boolean> => inOrder(async () => {
  const entry = trashEntries().find((e) => e.record.id === id);
  if (!entry) return false;
  const back = revive(entry.record, all.find((r) => r.id === id), Date.now());
  await put(back, back.updatedAt);
  await discard(new Set([id]));
  return true;
});

/** Οριστική διαγραφή από τα «Πρόσφατα διαγραμμένα», μαζί με τα αρχεία. */
export const purgeRecords = (ids: string[]): Promise<void> => inOrder(() => discard(new Set(ids)));

/** Βγάζει καταχωρίσεις από τα διαγραμμένα και σβήνει όσα αρχεία τους δεν χρησιμοποιεί καμία άλλη εγγραφή. */
async function discard(ids: ReadonlySet<string>): Promise<void> {
  const files = referencedBlobs(trashEntries().filter((e) => ids.has(e.record.id)).map((e) => e.record));
  await dropTrash(ids);
  const used = usedBlobs();
  await blobStore.remove([...files].filter((id) => !used.has(id)));
  set([...all]); // ειδοποίηση: άλλαξαν τα διαγραμμένα
}

/** Όσα πέρασαν τις ημέρες τους, και όσα ξαναζωντάνεψαν από αλλού (αντίγραφο, άλλη συσκευή, διακοπή στη μέση). */
async function tidyTrash(): Promise<void> {
  const now = Date.now(), live = new Set(all.filter((r) => !r.deleted).map((r) => r.id));
  const gone = trashEntries().filter((e) => isExpired(e, now) || live.has(e.record.id)).map((e) => e.record.id);
  if (gone.length) await discard(new Set(gone));
}

/** Αρχεία που χρησιμοποιούν οι ζωντανές εγγραφές ή τα «Πρόσφατα διαγραμμένα». */
const usedBlobs = () => referencedBlobs([...all, ...trashEntries().map((e) => e.record)]);

/** Σβήνει αρχεία που έφυγαν από μια εγγραφή, εκτός αν τα χρησιμοποιεί άλλη (ίδιο εγχειρίδιο σε πολλές καρτέλες) ή τα διαγραμμένα. */
export const dropFiles = (ids: string[]): Promise<void> => inOrder(async () => {
  for (const id of ids) leftovers.add(id);
  const used = usedBlobs();
  await blobStore.remove([...leftovers].filter((id) => !used.has(id)));
  leftovers.clear();
});
/** όσα δεν σβήστηκαν γιατί απέτυχε η βάση: ξαναδοκιμάζονται στο επόμενο σβήσιμο */
const leftovers = new Set<string>();

/** Συγχώνευση εισερχόμενων εγγραφών (αντίγραφο ασφαλείας / άλλη συσκευή) με τον κανόνα του domain/merge. */
export const mergeRecords = (incoming: LibraryRecord[]): Promise<MergeResult<LibraryRecord>> => inOrder(async () => {
  const before = new Set(all);
  const r = merge(all, incoming, isItem);
  await idb.write('items', { put: await Promise.all(r.records.filter((x) => !before.has(x)).map(seal)) });
  set(r.records);
  await tidyTrash();
  await pruneBlobs();
  return r;
});

/** Σβήνει αρχεία που δεν ανήκουν πια σε καμία εγγραφή (π.χ. μετά από συγχώνευση που έφερε διαγραφές). */
async function pruneBlobs(): Promise<void> {
  if (unreadable) return;
  await blobStore.remove(orphansOf(await blobStore.keys(), usedBlobs()));
}

/** Διαγραφή ΟΛΩΝ των δεδομένων αυτής της συσκευής, μαζί με το κλειδί κρυπτογράφησης και όσα περιμένουν από την Κοινοποίηση. Μετά χρειάζεται επανεκκίνηση. */
export const wipeAll = (): Promise<void> => inOrder(async () => {
  await destroyLocalData();
  await clearShared().catch(() => {});
  forgetTrash();
  set([]);
});
