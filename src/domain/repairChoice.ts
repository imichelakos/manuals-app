/**
 * «Επισκευή ή αλλαγή;»: όσα ξέρουμε για τη συσκευή, δίπλα στην προσφορά του τεχνικού και στην τιμή ενός καινούργιου. Δεν
 * προβλέπει πόσο θα αντέξει ούτε τι θα χαλάσει μετά (απόφαση 30/12/2026) και δεν δίνει συμβουλή: την απόφαση την παίρνει ο χρήστης.
 */
import { DEFAULT_CURRENCY, purchaseCurrency } from './currency';
import type { IsoDate } from './dates';
import type { Item, WarrantyPart } from './model';
import { ownershipOf, type Ownership } from './stats';
import type { Task } from './task';
import { coveredParts, warrantyInfo } from './warranty';

export interface RepairFacts {
  currency: string;
  /** έως πότε ισχύει η εγγύηση· null: δεν ισχύει ή δεν ξέρουμε */
  warrantyUntil: IsoDate | null;
  /** μέρη που καλύπτονται ακόμη με δική τους εγγύηση */
  parts: WarrantyPart[];
  own: Ownership;
  repairCount: number;
  /** τιμή ενός αντίστοιχου καινούργιου (η «αξία αντικατάστασης σήμερα») */
  newPrice: number | null;
  /** προσφορά / τιμή καινούργιου */
  share: number | null;
  /** όλες οι επισκευές μαζί με αυτή / τιμή καινούργιου· μόνο όταν υπάρχουν παλιές */
  shareWithPast: number | null;
}

export const repairCurrency = (item: Item, last: string): string => (item.insurance?.value !== undefined ? item.insurance.currency ?? DEFAULT_CURRENCY : purchaseCurrency(item.purchase, last));

export function repairFacts(item: Item, tasks: Task[], quote: number | null, currency: string, today: IsoDate): RepairFacts {
  const w = warrantyInfo(item, today), own = ownershipOf(item, tasks, currency, today);
  const value = item.insurance?.value, newPrice = value && (item.insurance!.currency ?? DEFAULT_CURRENCY) === currency ? value : null;
  const of = (n: number) => (newPrice && quote ? n / newPrice : null);
  return {
    currency, own, newPrice, parts: coveredParts(item, today),
    warrantyUntil: w.state === 'active' || w.state === 'expiring' ? w.until : null,
    repairCount: tasks.filter((t) => t.itemId === item.id && t.kind === 'repair').reduce((n, t) => n + t.done.length, 0),
    share: of(quote ?? 0), shareWithPast: own.repairs > 0 ? of((quote ?? 0) + own.repairs) : null,
  };
}
