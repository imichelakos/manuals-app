/**
 * Προϊόντα που ο χρήστης δεν έχει πια: φεύγουν από Βιβλιοθήκη, αξία, ασφάλεια και υπενθυμίσεις, αλλά κρατούν ιστορικό,
 * παραστατικά και κόστη. Διαφέρει από τη διαγραφή (domain/trash), που είναι για λάθη.
 */
import type { Item } from './model';

export const goneKinds = ['sold', 'given', 'recycled', 'broken', 'lost'] as const;
export type GoneKind = (typeof goneKinds)[number];
export const isGone = (i: Item): boolean => i.gone !== undefined;
/** Τι μπορεί να καλύπτει η ασφάλεια: μένουν διαθέσιμα στη δήλωση ζημιάς. */
export const isLoss = (i: Item): boolean => i.gone?.how === 'broken' || i.gone?.how === 'lost';
/** Αλλάζει χέρια: ο επόμενος θα έχει πρόσβαση σε ό,τι έμεινε μέσα στη συσκευή. */
export const changesHands = (how: GoneKind): boolean => how === 'sold' || how === 'given' || how === 'recycled';
/** Νεότερα πρώτα. */
export const byGoneDate = (a: Item, b: Item): number => (b.gone?.date ?? '').localeCompare(a.gone?.date ?? '') || b.updatedAt - a.updatedAt;
