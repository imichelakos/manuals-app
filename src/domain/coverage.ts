/**
 * Σύγκριση της αξίας όσων έχει ο χρήστης με το ασφαλισμένο κεφάλαιο περιεχομένου. Μόνο αριθμητική πάνω σε ό,τι έγραψε ο
 * ίδιος: δεν εκτιμά αξίες, δεν μετατρέπει νομίσματα και δεν λέει πόσο πρέπει να ασφαλιστεί.
 *
 * Αξία προϊόντος: η «αξία αντικατάστασης σήμερα», αλλιώς η τιμή αγοράς (που μπορεί να είναι παλιά, γι' αυτό μετριέται
 * χωριστά πόσα προϊόντα βασίζονται σε αυτή). Τα οχήματα δεν μετρούν αν δεν το ζητήσει ο χρήστης.
 */
import type { Estimate } from './estimate';
import { currencyOf, DEFAULT_CURRENCY } from './currency';
import { hasReceipt, type Item } from './model';
import type { IsoDate } from './dates';
import { policyState, type Policy } from './policy';

export type ValueSource = 'replacement' | 'purchase' | 'none' | 'other-currency';
export interface ValueLine { item: Item; included: boolean; source: ValueSource; amount: number }
export interface RoomValue { room: string; count: number; amount: number }
export interface Coverage {
  currency: string;
  lines: ValueLine[];
  /** ανά χώρο, μεγαλύτερη αξία πρώτα· '' = χωρίς χώρο */
  rooms: RoomValue[];
  items: number;
  estimates: number;
  total: number;
  /** άθροισμα των κεφαλαίων περιεχομένου όσων ασφαλιστηρίων δεν έχουν λήξει· null: κανένα */
  capital: number | null;
  /** υπάρχει κεφάλαιο, αλλά μόνο σε ασφαλιστήριο που έχει λήξει */
  expired: boolean;
  /** πόσο ξεπερνά η αξία το κεφάλαιο (0 αν δεν το ξεπερνά) */
  over: number;
  /** κεφάλαιο / αξία όταν η αξία είναι μεγαλύτερη, αλλιώς 1 */
  ratio: number;
  /** true: όλα τα ασφαλιστήρια «σε πρώτο κίνδυνο»· false: κάποιο όχι· undefined: δεν είναι γνωστό */
  firstLoss: boolean | undefined;
  /** όσα μετρούν αλλά: δεν έχουν αξία / έχουν άλλο νόμισμα / βασίζονται στην τιμή αγοράς / δεν έχουν παραστατικό */
  noValue: number;
  otherCurrency: number;
  fromPurchase: number;
  noReceipt: number;
}

export const isIncluded = (i: Item): boolean => i.insurance?.included ?? i.category !== 'vehicle';

function valueOf(i: Item, currency: string): Pick<ValueLine, 'source' | 'amount'> {
  const r = i.insurance;
  const found = r?.value !== undefined ? { source: 'replacement' as const, amount: r.value, currency: r.currency ?? DEFAULT_CURRENCY }
    : i.purchase.price !== undefined ? { source: 'purchase' as const, amount: i.purchase.price, currency: currencyOf(i.purchase) } : null;
  if (!found) return { source: 'none', amount: 0 };
  return found.currency === currency ? found : { source: 'other-currency', amount: 0 };
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function coverageOf(items: Item[], estimates: Estimate[], policies: Policy[], today: IsoDate): Coverage {
  const withCapital = policies.filter((p) => p.contents !== undefined);
  const insured = withCapital.filter((p) => policyState(p, today).state !== 'expired');
  // νόμισμα της σύγκρισης: του πρώτου ασφαλιστηρίου με κεφάλαιο· ό,τι είναι σε άλλο δεν προστίθεται
  const currency = (insured[0] ?? withCapital[0] ?? policies[0])?.currency ?? DEFAULT_CURRENCY;
  const same = insured.filter((p) => (p.currency ?? DEFAULT_CURRENCY) === currency);
  const lines = items.map((item): ValueLine => { const v = valueOf(item, currency); return { item, included: isIncluded(item), source: v.source, amount: v.amount }; });
  const counted = lines.filter((l) => l.included);

  const rooms = new Map<string, RoomValue>();
  for (const l of counted) {
    const room = l.item.room.trim();
    const r = rooms.get(room) ?? { room, count: 0, amount: 0 };
    rooms.set(room, { room, count: r.count + 1, amount: cents(r.amount + l.amount) });
  }
  const itemsSum = cents(counted.reduce((n, l) => n + l.amount, 0));
  const estimatesSum = cents(estimates.reduce((n, e) => n + ((e.currency ?? DEFAULT_CURRENCY) === currency ? e.amount ?? 0 : 0), 0));
  const total = cents(itemsSum + estimatesSum);
  const capital = same.length ? cents(same.reduce((n, p) => n + p.contents!, 0)) : null;
  const over = capital === null ? 0 : Math.max(0, cents(total - capital));
  const count = (s: ValueSource) => counted.filter((l) => l.source === s).length;
  return {
    currency, lines, items: itemsSum, estimates: estimatesSum, total, capital, over,
    expired: withCapital.length > 0 && insured.length === 0,
    rooms: [...rooms.values()].sort((a, b) => b.amount - a.amount || (a.room < b.room ? -1 : 1)),
    ratio: over > 0 ? capital! / total : 1,
    firstLoss: same.some((p) => p.firstLoss === false) ? false : same.length > 0 && same.every((p) => p.firstLoss) ? true : undefined,
    noValue: count('none'),
    otherCurrency: count('other-currency') + estimates.filter((e) => e.amount !== undefined && (e.currency ?? DEFAULT_CURRENCY) !== currency).length,
    fromPurchase: count('purchase'),
    noReceipt: counted.filter((l) => !hasReceipt(l.item)).length,
  };
}

/**
 * Χώρες όπου έχει ελεγχθεί στον νόμο ότι η αποζημίωση μειώνεται αναλογικά σε υπασφάλιση. Ελλάδα: Ν. 2496/1997, άρθρο 17
 * παρ. 1. Αλλού η εφαρμογή δείχνει μόνο τη διαφορά, χωρίς παράδειγμα μείωσης.
 */
const PROPORTIONAL = new Set(['GR']);
export const proportionalApplies = (languages: readonly string[]): boolean => {
  const region = languages.map((l) => l.split('-').find((p, i) => i > 0 && /^[A-Z]{2}$/i.test(p))?.toUpperCase()).find(Boolean);
  return !!region && PROPORTIONAL.has(region);
};
