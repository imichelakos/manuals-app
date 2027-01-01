/**
 * Κοινά για την ανάγνωση παραστατικών: γραμμές, ποσά, και λέξεις-κλειδιά που αντέχουν τα λάθη του OCR. Οι κανόνες προέρχονται
 * από τον σαρωτή αποδείξεων του GF Smart Choice (receiptParse).
 */
import { receiptWords } from './lexicon';
import { latin, norm, words } from './text';

// το OCR γράφει ελληνικά κεφαλαία με λατινικά που μοιάζουν («ZYNOAO») — μόνο για τον έλεγχο λέξεων-κλειδιών
const LOOK: Record<string, string> = { A: 'Α', B: 'Β', E: 'Ε', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', X: 'Χ', Y: 'Υ', Z: 'Ζ' };
export const greekish = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[ABEHIKMNOPTXYZ]/g, (c) => LOOK[c]!);

// σύμβολα από τον θόρυβο του χαρτιού στις άκρες της γραμμής
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s'"`~|.,:;_•·°“”‘’«»*#=-]+|[\s'"`~|:;_•·°“”‘’«»*#=-]+$/g, '');
export const letters = (s: string) => s.match(/\p{L}/gu)?.length ?? 0;
export const linesOf = (text: string): string[] => text.split(/\r?\n/).map(clean).filter((l) => /\p{L}{3}|\d{3}/u.test(l));

// ποσό με δύο δεκαδικά: «499,00», «1.299,00», «1 299.00», «499, 00» — όχι κομμάτι ημερομηνίας ή μεγαλύτερου αριθμού
const AMOUNT = /(?<![\d.,/-])(\d{1,3}(?:[. ]\d{3})+|\d{1,6})[.,]\s?(\d{2})(?![\d/]|[.,-]\d|\s?%)/g;
export const amountsOf = (line: string): number[] =>
  [...line.matchAll(AMOUNT)].map((m) => Number(`${m[1]!.replace(/\D/g, '')}.${m[2]}`)).filter((n) => n > 0);

/** Η γραμμή χωρίς τα ποσά, τα ποσοστά και τα σύμβολα νομισμάτων. */
export const stripAmounts = (line: string): string => line.replace(/\d{1,2}(?:[.,]\d{1,2})?\s?%/g, ' ').replace(AMOUNT, ' ').replace(/[€$£¥]|(?<!\p{L})(?:EUR|ΕΥΡΩ|USD|GBP)(?!\p{L})/giu, ' ');

/** λέξεις μιας γραμμής σε μορφή greekish, χωρίς τελείες συντομογραφιών («Α.Φ.Μ.» → «ΑΦΜ») */
export const tokens = (line: string) => greekish(line.replace(/(?<=\p{L})\.(?=\p{L}|\s|$)/gu, '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** λέξεις ενός ονόματος, με λατινικούς χαρακτήρες και χωρίς τόνους */
export const tokensOf = (s: string): string[] => words(norm(s)).map(latin);
export const starts = (prefixes: string[]) => { const p = prefixes.map(greekish); return (line: string) => tokens(line).some((w) => p.some((x) => w.startsWith(x))); };
export const has = (list: string[]) => { const p = new Set(list.map(greekish)); return (line: string) => tokens(line).some((w) => p.has(w)); };

const totalWord = starts(receiptWords('total'));
const TOTAL_OCR = /^[ΣΖ2]ΥΝ[ΟΘ0][ΛΑD]/; // «ΣΥΝΟΛΟ» όπως το χαλάει το OCR: 2YNOAD, ZYNOΛO
const partialPrefix = starts([...receiptWords('partial'), ...receiptWords('tax')]);
const partialWord = has(receiptWords('partialWord'));
const partial = (line: string) => partialPrefix(line) || partialWord(line);
export const isTotal = (line: string) => (totalWord(line) || TOTAL_OCR.test(greekish(line))) && !partial(line);
export const isTax = has(receiptWords('tax'));
/** Εδώ τελειώνουν τα είδη: μερικό ή τελικό σύνολο, φόρος. */
export const isTotalOrTax = (line: string): boolean => isTotal(line) || partial(line) || isTax(line);
