/** Τα προϊόντα: η όψη τους πάνω στην κοινή αποθήκη εγγραφών (data/records). */
import { useSyncExternalStore } from 'react';
import { emptyItem, type Item } from '@/domain/model';
import { isGone } from '@/domain/gone';
import { isItem, type LibraryRecord } from '@/domain/records';
import { deleteRecord, mergeRecords, onRecordsChange, purgeRecords, recordView, saveRecord, updateRecord } from './records';

const all = recordView(isItem, { deleted: false });
const owned = recordView((r: LibraryRecord): r is Item => isItem(r) && !isGone(r), { deleted: false });
const gone = recordView((r: LibraryRecord): r is Item => isItem(r) && isGone(r), { deleted: false });

/** Όσα έχει ο χρήστης: αυτά βλέπει όλη η εφαρμογή, εκτός αν χρειάζεται το ιστορικό. */
export const useItems = (): Item[] => useSyncExternalStore(onRecordsChange, owned);
/** Όσα δεν έχει πια (domain/gone). */
export const useGoneItems = (): Item[] => useSyncExternalStore(onRecordsChange, gone);
/** Και τα δύο: για ιστορικό εργασιών, έξοδα, ζημιές. Όχι τα διαγραμμένα. */
export const useAllItems = (): Item[] => useSyncExternalStore(onRecordsChange, all);
export const useItem = (id: string | undefined): Item | undefined => useAllItems().find((i) => i.id === id);
export const liveItems = owned;
export const getItem = (id: string): Item | undefined => all().find((i) => i.id === id);

/** Αποθήκευση νέου ή αλλαγμένου προϊόντος. */
export const saveItem = (item: Item): Promise<Item> => saveRecord(item);

/**
 * Αλλαγή πεδίων υπάρχοντος προϊόντος· το `patch` παίρνει την τρέχουσα εκδοχή, με όσες αλλαγές προηγήθηκαν.
 * Εκτελείται αργότερα: τιμές από συμβάν (e.target.value) διαβάζονται πριν από την κλήση, όχι μέσα στο `patch`.
 */
export const updateItem = (id: string, patch: (cur: Item) => Item): Promise<Item | undefined> => updateRecord(() => getItem(id), patch);

/** Πολλά νέα προϊόντα μαζί (εισαγωγή πίνακα): μία εγγραφή στον δίσκο, μία ενημέρωση της οθόνης. */
export const addItems = (items: Item[]): Promise<unknown> => mergeRecords(items);
/** Αναίρεση εισαγωγής: φεύγουν οριστικά, χωρίς να γεμίσουν τα «Πρόσφατα διαγραμμένα». */
export async function removeItems(ids: string[]): Promise<void> {
  for (const id of ids) await deleteItem(id);
  await purgeRecords(ids);
}

/** Διαγραφή: το προϊόν γίνεται ταφόπλακα (χωρίς στοιχεία) και πηγαίνει στα «Πρόσφατα διαγραμμένα». */
export const deleteItem = (id: string): Promise<void> => deleteRecord(() => getItem(id), (cur) => emptyItem(cur.createdAt));
