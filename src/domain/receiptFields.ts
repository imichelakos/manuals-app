/**
 * Προτάσεις πεδίων από το κείμενο ενός παραστατικού: ημερομηνία, κατάστημα, τιμή, σειριακός αριθμός — και όλες οι
 * γραμμές, για να διαλέξει ο χρήστης όποια λείπει. ΜΟΝΟ προτάσεις: τίποτα δεν μπαίνει σε πεδίο χωρίς πάτημα
 * (απόφαση 25/12/2026). Οι κανόνες που αντέχουν τα λάθη του OCR προέρχονται από τον σαρωτή αποδείξεων του GF Smart
 * Choice (receiptParse). Χωρίς λίστα καταστημάτων: το όνομα βγαίνει από την κεφαλίδα ή από καταστήματα που έχει ήδη
 * γράψει ο χρήστης.
 */
import { currenciesIn } from './currency';
import type { IsoDate } from './dates';
import { extractDates } from './receiptHints';
import { receiptWords } from './lexicon';
import { latin, norm, within1, words } from './text';

/** currencies: το νόμισμα του παραστατικού· πολλά όταν το σύμβολο είναι διφορούμενο («$»)· κενό όταν δεν γράφεται */
export interface ReceiptFields { dates: IsoDate[]; stores: string[]; prices: number[]; currencies: string[]; serials: string[]; lines: string[] }
/** main: ελληνικά και αγγλικά μαζί (ή το κείμενο του PDF)· digits: το πέρασμα που διαβάζει καλύτερα ψηφία και κωδικούς */
export interface ReceiptSource { main: string; digits: string }
export interface ReceiptContext { today: IsoDate; name: string; brand: string; model: string; knownStores: readonly string[]; currency: string }

const MAX_LINES = 40;
const HEADER_LINES = 8;

// το OCR γράφει ελληνικά κεφαλαία με λατινικά που μοιάζουν («ZYNOAO») — μόνο για τον έλεγχο λέξεων-κλειδιών
const LOOK: Record<string, string> = { A: 'Α', B: 'Β', E: 'Ε', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', X: 'Χ', Y: 'Υ', Z: 'Ζ' };
const greekish = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[ABEHIKMNOPTXYZ]/g, (c) => LOOK[c]!);

// σύμβολα από τον θόρυβο του χαρτιού στις άκρες της γραμμής
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s'"`~|.,:;_•·°“”‘’«»*#=-]+|[\s'"`~|:;_•·°“”‘’«»*#=-]+$/g, '');
const letters = (s: string) => s.match(/\p{L}/gu)?.length ?? 0;
export const linesOf = (text: string): string[] => text.split(/\r?\n/).map(clean).filter((l) => /\p{L}{3}|\d{3}/u.test(l));

// ποσό με δύο δεκαδικά: «499,00», «1.299,00», «1 299.00», «499, 00» — όχι κομμάτι ημερομηνίας ή μεγαλύτερου αριθμού
const AMOUNT = /(?<![\d.,/-])(\d{1,3}(?:[. ]\d{3})+|\d{1,6})[.,]\s?(\d{2})(?![\d/]|[.,-]\d|\s?%)/g;
export const amountsOf = (line: string): number[] =>
  [...line.matchAll(AMOUNT)].map((m) => Number(`${m[1]!.replace(/\D/g, '')}.${m[2]}`)).filter((n) => n > 0);

/** λέξεις μιας γραμμής σε μορφή greekish, χωρίς τελείες συντομογραφιών («Α.Φ.Μ.» → «ΑΦΜ») */
const tokens = (line: string) => greekish(line.replace(/(?<=\p{L})\.(?=\p{L}|\s|$)/gu, '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const starts = (prefixes: string[]) => { const p = prefixes.map(greekish); return (line: string) => tokens(line).some((w) => p.some((x) => w.startsWith(x))); };
const has = (list: string[]) => { const p = new Set(list.map(greekish)); return (line: string) => tokens(line).some((w) => p.has(w)); };

const totalWord = starts(receiptWords('total'));
const TOTAL_OCR = /^[ΣΖ2]ΥΝ[ΟΘ0][ΛΑD]/; // «ΣΥΝΟΛΟ» όπως το χαλάει το OCR: 2YNOAD, ZYNOΛO
const partialPrefix = starts([...receiptWords('partial'), ...receiptWords('tax')]);
const partialWord = has(receiptWords('partialWord'));
const partial = (line: string) => partialPrefix(line) || partialWord(line);
const isTotal = (line: string) => (totalWord(line) || TOTAL_OCR.test(greekish(line))) && !partial(line);
const isTax = has(receiptWords('tax'));

/** Γραμμή που αναφέρει το ίδιο το προϊόν: ο κωδικός μοντέλου (με ένα λάθος OCR) ή η μάρκα / λέξη του ονόματος. */
function mentions(line: string, c: ReceiptContext): boolean {
  const flat = (s: string) => latin(norm(s)).replace(/[^a-z0-9]/g, '');
  const toks = words(norm(line)).map(latin);
  const model = flat(c.model);
  if (model.length >= 5 && line.split(' ').some((w) => within1(flat(w), model))) return true;
  return words(norm(`${c.brand} ${c.name}`)).map(latin).filter((w) => w.length >= 4).some((w) => toks.some((x) => within1(x, w)));
}

function prices(texts: string[], c: ReceiptContext): number[] {
  const product: number[] = [], total: number[] = [];
  for (const text of texts) {
    const rows = linesOf(text);
    rows.forEach((row, i) => {
      if (isTotal(row)) { total.push(...amountsOf(row).slice(-1)); return; }
      if (isTax(row) || !mentions(row, c)) return;
      // η τιμή στην ίδια γραμμή, αλλιώς στην επόμενη (περιγραφή και από κάτω κωδικός με τιμή)
      const next = rows[i + 1];
      const own = amountsOf(row);
      product.push(...(own.length ? own : next && !isTotal(next) && !isTax(next) ? amountsOf(next) : []).slice(-1));
    });
  }
  return [...new Set([...product, ...total])].slice(0, 3);
}

// νομική μορφή στο τέλος της γραμμής: το πιο βέβαιο σημάδι επωνυμίας
const COMPANY = new Set(receiptWords('company').map(greekish));
const isCompany = (line: string) => COMPANY.has(tokens(line).at(-1) ?? '');
// γραμμές της κεφαλίδας που δεν είναι όνομα καταστήματος (τύπος παραστατικού, διεύθυνση, φορολογικά)
const notStorePrefix = starts(receiptWords('notStore'));
const notStoreWord = has(receiptWords('notStoreWord'));
const street = has(receiptWords('street'));
const isAddress = (line: string) => /\d/.test(line) && street(line);

function stores(main: string, c: ReceiptContext): string[] {
  // η κεφαλίδα τελειώνει στο πρώτο ποσό: από εκεί και κάτω είναι είδη, σύνολα και όροι
  const all = linesOf(main);
  const firstAmount = all.findIndex((l) => amountsOf(l).length > 0);
  const head = all.slice(0, Math.min(HEADER_LINES, firstAmount < 0 ? HEADER_LINES : firstAmount));
  // λέξεις της κεφαλίδας, και κάθε γραμμή ενωμένη (το OCR σπάει ονόματα: «ΣΚΛΑΒΕΝΙ ΤΗΣ»)
  const headWords = new Set(head.flatMap((l) => { const w = words(norm(l)).map(latin); return [...w, w.join('')]; }));
  const isKnown = (s: string) => { const w = words(norm(s)).map(latin).filter((x) => x.length >= 3); return w.length > 0 && w.every((x) => [...headWords].some((h) => h === x || (x.length >= 5 && within1(h, x)))); };
  const mine = [...new Set(c.knownStores)].filter(isKnown);
  const named = head.filter((l) => letters(l) >= 5 && letters(l) / l.replace(/\s/g, '').length >= 0.7
    && !notStorePrefix(l) && !notStoreWord(l) && !isAddress(l) && !isTotal(l) && !amountsOf(l).length);
  // επωνυμία με νομική μορφή, αν υπάρχει· αλλιώς οι πρώτες γραμμές που δεν μιλούν για το ίδιο το προϊόν
  const companies = named.filter(isCompany);
  return [...new Set([...mine, ...(companies.length ? companies : named.filter((l) => !mentions(l, c)))])].slice(0, 2);
}

const SERIAL = new RegExp(`(?:${receiptWords('serial').join('|')})[\\s.:#]*([A-Z0-9][A-Z0-9/-]{5,29})(?![A-Z0-9])`, 'gi');
const serials = (texts: string[]) =>
  [...new Set(texts.flatMap((x) => [...x.normalize('NFD').replace(/\p{M}/gu, '').matchAll(SERIAL)].map((m) => m[1]!.toUpperCase())))]
    .filter((s) => (s.match(/\d/g)?.length ?? 0) >= 3).slice(0, 2);

export function receiptFields(src: ReceiptSource, c: ReceiptContext): ReceiptFields {
  const texts = src.digits === src.main ? [src.main] : [src.main, src.digits];
  return {
    dates: extractDates(texts.join('\n'), c.today),
    stores: stores(src.main, c),
    prices: prices(texts, c),
    currencies: currenciesIn(texts.join('\n'), c.currency),
    serials: serials(texts),
    lines: [...new Set(linesOf(src.main))].slice(0, MAX_LINES),
  };
}
