/**
 * Νομίσματα για την τιμή αγοράς: κωδικοί ISO 4217. Η λίστα είναι οι συνηθισμένες επιλογές της οθόνης· το μοντέλο δέχεται
 * οποιονδήποτε έγκυρο τριγράμματο κωδικό. Τιμή χωρίς νόμισμα (παλιές εγγραφές) σημαίνει ευρώ.
 */
export const DEFAULT_CURRENCY = 'EUR';
export const COMMON_CURRENCIES = [
  'EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY', 'JPY', 'CNY', 'CAD', 'AUD',
] as const;
export const CURRENCY_CODE = /^[A-Z]{3}$/;

/** Το νόμισμα μιας τιμής που έχει ήδη αποθηκευτεί. */
export const currencyOf = (p: { price?: number; currency?: string }): string => p.currency ?? DEFAULT_CURRENCY;
/** Νόμισμα για μια νέα τιμή: της τιμής που υπάρχει ήδη· χωρίς τιμή, το τελευταίο που χρησιμοποίησε ο χρήστης. */
export const purchaseCurrency = (p: { price?: number; currency?: string }, last: string): string => (p.price !== undefined || p.currency ? currencyOf(p) : last);

/**
 * Ποσό όπως το γράφει ο χρήστης → αριθμός με έως δύο δεκαδικά, ή null. Τελεία και κόμμα σημαίνουν άλλο πράγμα σε κάθε
 * χώρα: όταν υπάρχουν και τα δύο, δεκαδικό είναι το τελευταίο· μόνο του, ένα διαχωριστικό πριν από ακριβώς τρία ψηφία
 * χωρίζει χιλιάδες («1.299», «20,000»), γιατί κανένα ποσό δεν γράφεται με τρία δεκαδικά.
 */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const at = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const both = s.includes('.') && s.includes(',');
  const repeated = at >= 0 && s.split(s[at]!).length > 2;
  const decimal = at >= 0 && !repeated && (both || s.length - at - 1 !== 3);
  const n = Number(decimal ? `${s.slice(0, at).replace(/\D/g, '')}.${s.slice(at + 1)}` : s.replace(/\D/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
/** Ποσό μέσα σε πεδίο: χωρίς διαχωριστικά χιλιάδων, με κόμμα. */
export const amountInput = (n: number | undefined): string => (n === undefined ? '' : String(n).replace('.', ','));
