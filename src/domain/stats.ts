/**
 * Στατιστικά της βιβλιοθήκης: έξοδα ανά έτος και συνολικό κόστος κατοχής. Μόνο ποσά που έγραψε ο χρήστης, σε ένα νόμισμα κάθε
 * φορά· όσα είναι σε άλλο μετριούνται χωριστά και δεν μετατρέπονται. Η αξία υπολογίζεται στο domain/coverage.
 */
import { currencyOf, DEFAULT_CURRENCY } from './currency';
import { daysBetween, type IsoDate } from './dates';
import type { Item } from './model';
import type { Task } from './task';

const cents = (n: number) => Math.round(n * 100) / 100;

export interface Spend { purchases: number; repairs: number; maintenance: number; total: number }
export interface YearSpend extends Spend { year: number; /** έσοδα από πωλήσεις· δεν αφαιρούνται από τα έξοδα */ sold: number }
export interface SpendStats { years: YearSpend[]; /** αγορές με τιμή αλλά χωρίς ημερομηνία */ undated: number; otherCurrency: number }

interface Cost { kind: 'purchases' | 'repairs' | 'maintenance'; amount: number; currency: string; date?: IsoDate }
const purchase = (i: Item): Cost[] => (i.purchase.price ? [{ kind: 'purchases', amount: i.purchase.price, currency: currencyOf(i.purchase), date: i.purchase.date }] : []);
const work = (t: Task): Cost[] => t.done.flatMap((d) => (d.cost ? [{ kind: t.kind === 'repair' ? 'repairs' as const : 'maintenance' as const, amount: d.cost, currency: d.currency ?? DEFAULT_CURRENCY, date: d.date }] : []));
function sum(costs: Cost[]): Spend {
  const of = (k: Cost['kind']) => cents(costs.reduce((n, c) => n + (c.kind === k ? c.amount : 0), 0));
  return { purchases: of('purchases'), repairs: of('repairs'), maintenance: of('maintenance'), total: cents(costs.reduce((n, c) => n + c.amount, 0)) };
}

const saleCurrency = (i: Item): string => i.gone?.currency ?? DEFAULT_CURRENCY;

/** Έξοδα ανά έτος, νεότερο πρώτα· έτη χωρίς έξοδα δεν εμφανίζονται. */
export function spendByYear(items: Item[], tasks: Task[], currency: string): SpendStats {
  const all = [...items.flatMap(purchase), ...tasks.flatMap(work)], same = all.filter((c) => c.currency === currency);
  const by = new Map<number, Cost[]>();
  for (const c of same) if (c.date) { const y = Number(c.date.slice(0, 4)); by.set(y, [...(by.get(y) ?? []), c]); }
  const sales = items.flatMap((i) => (i.gone?.amount && saleCurrency(i) === currency ? [{ year: Number(i.gone.date.slice(0, 4)), amount: i.gone.amount }] : []));
  for (const s of sales) if (!by.has(s.year)) by.set(s.year, []);
  return {
    years: [...by].map(([year, costs]) => ({ year, ...sum(costs), sold: cents(sales.reduce((n, s) => n + (s.year === year ? s.amount : 0), 0)) })).sort((a, b) => b.year - a.year),
    undated: same.filter((c) => !c.date).length, otherCurrency: all.length - same.length,
  };
}

const NOTHING: Omit<YearSpend, 'year'> = { purchases: 0, repairs: 0, maintenance: 0, total: 0, sold: 0 };
/** Συνεχόμενα έτη για διάγραμμα, παλιότερο πρώτα, έως `max` και τελευταίο το `last`· έτος χωρίς έξοδα μένει ως κενό. */
export function yearSeries(years: YearSpend[], max: number, last = Math.max(...years.map((y) => y.year))): YearSpend[] {
  const spent = years.filter((y) => y.total > 0 && y.year <= last).map((y) => y.year);
  if (!spent.length) return [];
  const from = Math.max(Math.min(...spent), last - max + 1);
  return Array.from({ length: last - from + 1 }, (_, i) => years.find((y) => y.year === from + i) ?? { year: from + i, ...NOTHING });
}

/** Συνολικό κόστος κατοχής: αγορά, επισκευές και συντηρήσεις. Ρεύμα και αναλώσιμα δεν τα ξέρουμε, άρα δεν περιλαμβάνονται. */
export interface Ownership extends Spend {
  item: Item;
  currency: string;
  /** ποσό πώλησης, όταν πουλήθηκε: μειώνει το κόστος ανά έτος */
  sold: number;
  /** χρόνια από την αγορά έως σήμερα ή έως ότου έφυγε· null: χωρίς ημερομηνία, ή λιγότερο από έτος (το κόστος ανά έτος θα έβγαινε παραπλανητικό) */
  years: number | null;
  perYear: number | null;
  otherCurrency: number;
}
export function ownershipOf(item: Item, tasks: Task[], currency: string, today: IsoDate): Ownership {
  const all = [...purchase(item), ...tasks.filter((t) => t.itemId === item.id).flatMap(work)], same = all.filter((c) => c.currency === currency), s = sum(same);
  const days = item.purchase.date ? daysBetween(item.purchase.date, item.gone?.date ?? today) : null;
  const sold = item.gone?.amount && saleCurrency(item) === currency ? item.gone.amount : 0;
  const years = days !== null && days >= 365 ? days / 365.25 : null;
  const each = years && s.purchases ? Math.max(0, s.total - sold) / years : null; // χωρίς την τιμή αγοράς θα ήταν μόνο οι επισκευές
  return { item, currency, ...s, sold, years, perYear: each !== null ? (each >= 10 ? Math.round(each) : cents(each)) : null, otherCurrency: all.length - same.length };
}
/** Όσα έχουν κάποιο κόστος, ακριβότερα πρώτα. */
export const ownershipList = (items: Item[], tasks: Task[], currency: string, today: IsoDate): Ownership[] =>
  items.map((i) => ownershipOf(i, tasks, currency, today)).filter((o) => o.total > 0).sort((a, b) => b.total - a.total || (a.item.id < b.item.id ? -1 : 1));
