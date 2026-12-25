/**
 * «Κάτι χάλασε;»: τι χρειάζεται ένας φάκελος (PDF) για ΕΝΑ προϊόν, ανάλογα με το πού θα δοθεί, και τι από αυτά υπάρχει
 * ήδη στην καρτέλα. Καθαρή λογική: τα κείμενα και η σύνταξη του PDF είναι αλλού (components/item/claimDoc, services/pdf).
 * Δεν κρίνει δικαιώματα του καταναλωτή (προθεσμίες, κάλυψη): δείχνει μόνο στοιχεία.
 */
import type { Attachment, Item } from './model';
import type { IsoDate } from './dates';
import { warrantyInfo, type WarrantyInfo } from './warranty';

export const claimKinds = ['warranty', 'return', 'insurance'] as const;
export type ClaimKind = (typeof claimKinds)[number];

export type ClaimField = 'warranty' | 'date' | 'price' | 'receipt' | 'serial';
/** Τι δείχνει ο έλεγχος σε κάθε περίπτωση, με τη σειρά που ενδιαφέρει εκείνον που θα το διαβάσει. */
const FIELDS: Record<ClaimKind, readonly ClaimField[]> = {
  warranty: ['warranty', 'receipt', 'serial'],
  return: ['date', 'receipt', 'serial'],
  insurance: ['receipt', 'price', 'serial'],
};

export interface ClaimCheck { field: ClaimField; present: boolean }

export interface Claim {
  checks: ClaimCheck[];
  warranty: WarrantyInfo;
  receipts: Attachment[];
}

export function claimFor(item: Item, kind: ClaimKind, today: IsoDate): Claim {
  const receipts = item.attachments.filter((a) => a.kind === 'receipt');
  const warranty = warrantyInfo(item, today);
  const has: Record<ClaimField, boolean> = {
    warranty: warranty.state !== 'none',
    date: !!item.purchase.date,
    price: item.purchase.price !== undefined,
    receipt: receipts.length > 0,
    serial: !!item.serial.trim(),
  };
  return { checks: FIELDS[kind].map((field) => ({ field, present: has[field] })), warranty, receipts };
}
