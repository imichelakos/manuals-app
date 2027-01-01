/**
 * Πόσο κοστίζει σήμερα ένα αντίστοιχο καινούργιο: τιμή αγοράς × μεταβολή του επίσημου δείκτη τιμών για το είδος και τη χώρα
 * (data/priceIndex.json). Πάντα πρόταση, ποτέ αξία από μόνη της. Χωρίς κατάλληλο δείκτη δεν υπολογίζεται τίποτα: ο γενικός
 * πληθωρισμός δεν λέει πόσο ακρίβυνε ένα ψυγείο.
 */
import { currencyOf } from './currency';
import { groupOf } from './groups';
import type { Item } from './model';

export type PriceKind = 'furniture' | 'large' | 'small' | 'tools' | 'computing' | 'av';
export interface PriceIndex {
  /** τελευταίος μήνας με τιμή, ΕΕΕΕ-ΜΜ */
  latest: string;
  first: number;
  countries: Record<string, { currency: string; series: Partial<Record<PriceKind, { now: number; years: (number | null)[] }>> }>;
}
export interface ReplacementEstimate { amount: number; currency: string; kind: PriceKind; country: string; year: number; latest: string }

export function priceKind(i: Pick<Item, 'group' | 'name' | 'category'>): PriceKind | null {
  switch (i.category) {
    case 'furniture': case 'tools': case 'computing': case 'av': return i.category;
    case 'smart': return 'computing';
    case 'collectible': return null; // η αξία τους δεν ακολουθεί τον δείκτη τιμών: έχουν εκτιμήσεις (domain/appraisal)
    case 'climate': return 'large'; // θέρμανση και κλιματισμός ανήκουν στις μεγάλες συσκευές του δείκτη
    case 'kitchen': case 'laundry': return groupOf(i) === 'large' ? 'large' : 'small';
    default: return groupOf(i) === 'large' ? 'large' : null; // περιποίηση, παιδικά, οχήματα, άλλο: κανένας από τους δείκτες
  }
}
/** Ο δείκτης μετρά ίδιες δυνατότητες: στα ηλεκτρονικά πέφτει πολύ πιο γρήγορα από την τιμή ενός σημερινού μοντέλου. */
export const losesBySpecs = (kind: PriceKind): boolean => kind === 'computing' || kind === 'av';

/** null: λείπει τιμή ή ημερομηνία, άλλο νόμισμα από της χώρας, χωρίς δείκτη, ή αγορά της ίδιας χρονιάς (η τιμή ισχύει ακόμη). */
export function estimateReplacement(i: Item, index: PriceIndex, country: string | undefined): ReplacementEstimate | null {
  const { price, date } = i.purchase, kind = priceKind(i), c = country ? index.countries[country] : undefined;
  if (!price || !date || !kind || !c || currencyOf(i.purchase) !== c.currency) return null;
  const s = c.series[kind], year = Number(date.slice(0, 4)), then = s?.years[year - index.first];
  if (!s || !then) return null;
  const amount = price * (s.now / then), step = amount >= 1000 ? 10 : amount >= 100 ? 5 : 1; // εκτίμηση: στρογγυλή, για να μη μοιάζει ακριβής
  return { amount: Math.max(1, Math.round(amount / step) * step), currency: c.currency, kind, country: country!, year, latest: index.latest };
}
