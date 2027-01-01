/**
 * Εκτιμήσεις αξίας με ημερομηνία, για όσα μπορεί να ανεβαίνουν σε αξία (έργα τέχνης, ρολόγια, κοσμήματα, συλλογές). Η νεότερη
 * γίνεται η «αξία σήμερα» του προϊόντος (insurance.value), ώστε στατιστικά, ασφάλεια και ζημιές να βλέπουν έναν αριθμό.
 */
import { currencyOf } from './currency';
import type { IsoDate } from './dates';
import type { Appraisal, Item } from './model';

/** Νεότερη πρώτα· ίδια μέρα: η τελευταία που γράφτηκε. */
export const appraisalsOf = (i: Item): Appraisal[] => (i.appraisals ?? []).map((a, n) => ({ a, n })).sort((x, y) => y.a.date.localeCompare(x.a.date) || y.n - x.n).map((x) => x.a);

function apply(i: Item, appraisals: Appraisal[]): Item {
  const next: Item = { ...i, appraisals: appraisals.length ? appraisals : undefined }, last = appraisalsOf(next)[0];
  // χωρίς εκτιμήσεις η αξία που είχαν δώσει φεύγει μαζί τους
  return { ...next, insurance: { ...i.insurance, value: last?.amount, currency: last?.currency } };
}
export const withAppraisal = (i: Item, a: Appraisal): Item => apply(i, [...(i.appraisals ?? []).filter((x) => x.id !== a.id), a]);
export const withoutAppraisal = (i: Item, id: string): Item => apply(i, (i.appraisals ?? []).filter((x) => x.id !== id));

export interface Growth { from: number; to: number; amount: number; /** σε σχέση με την αρχή */ ratio: number; currency: string; since: IsoDate | undefined; fromPurchase: boolean }
/** Από την αγορά (ή, χωρίς τιμή αγοράς στο ίδιο νόμισμα, από την πρώτη εκτίμηση) έως τη νεότερη εκτίμηση. */
export function growthOf(i: Item): Growth | null {
  const list = appraisalsOf(i), last = list[0];
  if (!last) return null;
  const { price, date } = i.purchase;
  const bought = price && currencyOf(i.purchase) === last.currency ? { amount: price, date } : null;
  const first = list.filter((a) => a.currency === last.currency).at(-1)!;
  const start = bought ?? (first.id !== last.id ? { amount: first.amount, date: first.date } : null);
  if (!start || !start.amount) return null;
  const amount = Math.round((last.amount - start.amount) * 100) / 100;
  return { from: start.amount, to: last.amount, amount, ratio: amount / start.amount, currency: last.currency, since: start.date, fromPurchase: bought !== null };
}
