/** Τα προϊόντα: η όψη τους πάνω στην κοινή αποθήκη εγγραφών (data/records). */
import { useSyncExternalStore } from 'react';
import { emptyItem, type Item } from '@/domain/model';
import { isItem } from '@/domain/records';
import { deleteRecord, mergeRecords, onRecordsChange, purgeRecords, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isItem, { deleted: false });

/** Τα ζωντανά προϊόντα (χωρίς διαγραμμένα). */
export const useItems = (): Item[] => useSyncExternalStore(onRecordsChange, live);
export const useItem = (id: string | undefined): Item | undefined => useItems().find((i) => i.id === id);
export const liveItems = live;
export const getItem = (id: string): Item | undefined => live().find((i) => i.id === id);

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
