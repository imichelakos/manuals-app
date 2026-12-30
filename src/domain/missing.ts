/** Τι λείπει από ένα προϊόν για να είναι πλήρες το αρχείο του (στατιστικά και φίλτρο της Βιβλιοθήκης). */
import { groupOf } from './groups';
import { coverOf, hasDigitalManual, hasReceipt, type Item } from './model';

export const missingKinds = ['receipt', 'manual', 'photo', 'serial', 'date', 'value'] as const;
export type Missing = (typeof missingKinds)[number];

const lacks: Record<Missing, (i: Item) => boolean> = {
  receipt: (i) => !hasReceipt(i),
  manual: (i) => !hasDigitalManual(i) && i.category !== 'collectible',
  photo: (i) => !coverOf(i),
  serial: (i) => !i.serial.trim() && groupOf(i) !== 'unpowered', // ένα τραπέζι δεν έχει σειριακό
  date: (i) => !i.purchase.date,
  value: (i) => i.purchase.price === undefined && i.insurance?.value === undefined,
};
export const isMissing = (i: Item, k: Missing): boolean => lacks[k](i);
