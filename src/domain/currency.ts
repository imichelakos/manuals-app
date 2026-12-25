/**
 * Νομίσματα για την τιμή αγοράς: κωδικοί ISO 4217. Η λίστα είναι οι συνηθισμένες επιλογές της οθόνης· το μοντέλο δέχεται
 * οποιονδήποτε έγκυρο τριγράμματο κωδικό. Τιμή χωρίς νόμισμα (παλιές εγγραφές) σημαίνει ευρώ.
 */
export const DEFAULT_CURRENCY = 'EUR';
export const COMMON_CURRENCIES = [
  'EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY', 'JPY', 'CNY', 'CAD', 'AUD', 'BRL', 'RUB',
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

/** Πώς γράφεται ένα νόμισμα δίπλα σε ποσό· περισσότεροι κωδικοί: το ίδιο σύμβολο σε πολλές χώρες. */
const MARKS: { write: string; codes: string[] }[] = [
  ...COMMON_CURRENCIES.map((c) => ({ write: c, codes: [c] })),
  { write: '€|EURO|Euro|euro|ΕΥΡΩ|Ευρώ|ευρώ', codes: ['EUR'] },
  { write: '£', codes: ['GBP'] },
  { write: 'zł|ZŁ|zl|ZL', codes: ['PLN'] },
  { write: 'Kč|KČ', codes: ['CZK'] },
  { write: 'Ft', codes: ['HUF'] },
  { write: 'lei|LEI', codes: ['RON'] },
  { write: 'лв|ЛВ', codes: ['BGN'] },
  { write: '₺|TL', codes: ['TRY'] },
  { write: '₽|руб|РУБ|р\\.', codes: ['RUB'] },
  { write: 'R\\$', codes: ['BRL'] },
  { write: 'US\\$', codes: ['USD'] },
  { write: 'CA?\\$', codes: ['CAD'] },
  { write: 'AU?\\$', codes: ['AUD'] },
  { write: '\\$', codes: ['USD', 'CAD', 'AUD'] },
  { write: 'kr|KR|Kr', codes: ['SEK', 'NOK', 'DKK'] },
  { write: '¥|￥', codes: ['JPY', 'CNY'] },
];
// δίπλα σε ποσό, πριν ή μετά, και όχι ως κομμάτι λέξης· decimals: μόνο ποσά με δύο δεκαδικά (πιο βέβαιο σημάδι)
const beside = (write: string, decimals: boolean) => decimals
  ? `(?<![\\p{L}$])(?:${write})\\s?\\d[\\d., ]*[.,]\\d{2}(?!\\d)|[.,]\\d{2}\\s?(?:${write})(?!\\p{L})`
  : `(?<![\\p{L}$])(?:${write})\\s?\\d|\\d\\s?(?:${write})(?!\\p{L})`;
const PATTERNS = MARKS.map((m) => ({ codes: m.codes, near: new RegExp(beside(m.write, false), 'gu') }));
const MONEY = new RegExp(MARKS.map((m) => beside(m.write, true)).join('|'), 'u');

/** Υπάρχει ποσό με νόμισμα; */
export const hasMoney = (text: string): boolean => MONEY.test(text);

/**
 * Το νόμισμα ενός παραστατικού: αυτό που γράφεται πιο συχνά δίπλα στα ποσά. Σύμβολο που ανήκει σε πολλά («$», «kr»)
 * σημαίνει το νόμισμα του χρήστη (`own`) αν ταιριάζει· αλλιώς επιστρέφονται όλα, για να διαλέξει. Κενό: δεν γράφεται.
 */
export function currenciesIn(text: string, own: string): string[] {
  const found = PATTERNS.map((p) => ({ codes: p.codes, n: text.match(p.near)?.length ?? 0 })).filter((p) => p.n > 0);
  const most = Math.max(0, ...found.map((p) => p.n));
  const codes = [...new Set(found.filter((p) => p.n === most).flatMap((p) => p.codes))];
  if (codes.length < 2) return codes;
  // «$499.00 … CAD»: ο κωδικός ξεκαθαρίζει το σύμβολο
  const exact = codes.filter((c) => found.some((p) => p.codes.length === 1 && p.codes[0] === c));
  const left = exact.length ? exact : codes;
  return left.includes(own) ? [own] : left;
}
