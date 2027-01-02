/**
 * Ίδια προϊόντα: ίδια μάρκα και μοντέλο, ή ίδιος κωδικός προϊόντος (SKU). Τα τεμάχια μιας αγοράς έχουν δικό τους σειριακό, χώρο
 * και εγγύηση, αλλά το ίδιο εγχειρίδιο: το αρχείο είναι ένα στην αποθήκη και το δείχνουν όλες οι καρτέλες.
 */
import { hasDigitalManual, newId, type Attachment, type Item } from './model';
import { norm } from './text';

const flat = (s: string | undefined) => norm(s ?? '').replace(/[^\p{L}\p{N}]+/gu, '');

/** πιο σύντομοι κωδικοί («1001») συμπίπτουν ανάμεσα σε καταστήματα */
const MIN_SKU = 6;

export function isTwin(a: Item, b: Item): boolean {
  if (a.id === b.id) return false;
  const model = flat(a.model), brand = flat(a.brand), sku = flat(a.sku);
  return (!!model && !!brand && model === flat(b.model) && brand === flat(b.brand)) || (sku.length >= MIN_SKU && sku === flat(b.sku));
}

const copies = (from: Item, now: number): Attachment[] =>
  from.attachments.filter((a) => a.kind === 'manual').map((a) => ({ ...a, id: newId(), addedAt: now }));

/**
 * Τι πρέπει να προστεθεί ώστε τα ίδια προϊόντα να έχουν το εγχειρίδιο: αν το έχει αυτό, σε όσα δεν έχουν κανένα· αν δεν το έχει,
 * σε αυτό από το πρώτο που έχει. Ό,τι έχει ήδη εγχειρίδιο δεν αλλάζει.
 */
export function manualSharing(item: Item, library: Item[], now: number = Date.now()): { itemId: string; attachments: Attachment[] }[] {
  const twins = library.filter((i) => isTwin(item, i));
  if (hasDigitalManual(item)) return twins.filter((i) => !hasDigitalManual(i)).map((i) => ({ itemId: i.id, attachments: copies(item, now) }));
  const donor = twins.find(hasDigitalManual);
  return donor ? [{ itemId: item.id, attachments: copies(donor, now) }] : [];
}
