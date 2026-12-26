/** Τα προϊόντα: η όψη τους πάνω στην κοινή αποθήκη εγγραφών (data/records). */
import { useSyncExternalStore } from 'react';
import { emptyItem, type Item } from '@/domain/model';
import { isItem } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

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

/** Διαγραφή: το προϊόν γίνεται ταφόπλακα (χωρίς στοιχεία) και τα αρχεία του σβήνονται από τη συσκευή. */
export const deleteItem = (id: string): Promise<void> => deleteRecord(() => getItem(id), (cur) => emptyItem(cur.createdAt));
