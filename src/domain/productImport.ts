/**
 * Προϊόντα από πίνακα άλλης εφαρμογής ή λογιστικού φύλλου (domain/csvParse). Κάθε στήλη πηγαίνει σε ένα πεδίο, στις
 * σημειώσεις ή πουθενά· η εφαρμογή προτείνει από τον τίτλο της (lexicon/) και ο χρήστης διορθώνει πριν μπει οτιδήποτε.
 */
import { CATEGORIES } from './categories';
import { suggestCategory } from './categorySuggest';
import { CURRENCY_CODE, currenciesIn, parseAmount } from './currency';
import { isValid, toIso, type IsoDate } from './dates';
import { findCategory } from './identify';
import { columnFields } from './lexicon';
import { emptyItem, type Item } from './model';
import { roomLabeler } from './rooms';
import { norm } from './text';

export const importFields = [
  'name', 'brand', 'model', 'serial', 'category', 'room', 'tags', 'date', 'store', 'price', 'value', 'currency', 'warrantyUntil', 'warrantyMonths', 'quantity', 'ean', 'notes',
] as const;
export type ImportField = (typeof importFields)[number];
/** note: «τίτλος: τιμή» στις σημειώσεις· skip: δεν εισάγεται */
export type ColumnTarget = ImportField | 'note' | 'skip';
export type DateOrder = 'dmy' | 'mdy';

export interface ImportTable { headers: string[]; rows: string[][] }

/** «HB.serial_number», «Serial Number», «Σειριακός αριθμός» → συγκρίσιμη μορφή */
const key = (header: string): string => norm(header.replace(/^HB\./i, '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const known = (header: string): ImportField | undefined => columnFields().get(key(header));

/** Η γραμμή των τίτλων: η πρώτη από τις αρχικές με δύο γνωστούς· πριν από αυτή μπορεί να υπάρχει τίτλος φύλλου. -1: δεν βρέθηκε. */
export const headerRow = (rows: string[][]): number => rows.slice(0, 10).findIndex((r) => r.filter((c) => known(c)).length >= 2);
export function tableOf(rows: string[][], header: number): ImportTable {
  const width = rows[0]?.length ?? 0;
  return header < 0
    ? { headers: Array.from({ length: width }, () => ''), rows }
    : { headers: rows[header]!, rows: rows.slice(header + 1) };
}

const isUrl = (s: string) => /^https?:\/\//i.test(s);
/** Πρόταση για κάθε στήλη. Ένα πεδίο παίρνει την πρώτη στήλη που του ταιριάζει· οι άλλες πάνε στις σημειώσεις, για να μη χαθούν. */
export function suggestTargets({ headers, rows }: ImportTable): ColumnTarget[] {
  const taken = new Set<ImportField>();
  return headers.map((h, i): ColumnTarget => {
    const values = rows.map((r) => r[i]!).filter(Boolean);
    if (!values.length || values.filter(isUrl).length > values.length / 2) return 'skip'; // άδεια, ή σύνδεσμοι φωτογραφιών της άλλης εφαρμογής
    const field = known(h);
    if (field === 'notes') return 'notes'; // περιγραφή και σημειώσεις ενώνονται
    if (!field || taken.has(field)) return h ? 'note' : 'skip';
    taken.add(field);
    return field;
  });
}

const NUMERIC = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/;
/** Πρώτα η ημέρα ή ο μήνας; Κρίνεται από όλη τη στήλη μαζί. null: και τα δύο ταιριάζουν, ρωτάμε. undefined: δεν χρειάζεται. */
export function dateOrder(values: string[]): DateOrder | null | undefined {
  const dates = values.flatMap((v) => { const m = NUMERIC.exec(v); return m ? [[+m[1]!, +m[2]!] as const] : []; });
  if (!dates.length) return undefined;
  if (dates.some(([a]) => a > 12)) return 'dmy';
  if (dates.some(([, b]) => b > 12)) return 'mdy';
  return dates.every(([a, b]) => a === b) ? undefined : null;
}
export function readDate(text: string, order: DateOrder): IsoDate | undefined {
  let y = 0, m = 0, d = 0;
  const iso = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?!\d)/.exec(text), numeric = NUMERIC.exec(text);
  if (iso) [y, m, d] = [+iso[1]!, +iso[2]!, +iso[3]!];
  else if (numeric) {
    [d, m] = order === 'dmy' ? [+numeric[1]!, +numeric[2]!] : [+numeric[2]!, +numeric[1]!];
    y = +numeric[3]! + (numeric[3]!.length === 2 ? 2000 : 0);
  } else if (/[a-z]{3}/i.test(text) && /\d{4}/.test(text)) { // «14 Mar 2025», «March 14, 2025»
    const p = new Date(text);
    if (!Number.isNaN(p.getTime())) [y, m, d] = [p.getFullYear(), p.getMonth() + 1, p.getDate()];
  }
  // «0001-01-01» και παρόμοια: η άλλη εφαρμογή εννοεί «χωρίς ημερομηνία»
  return y >= 1950 && y <= 2100 && isValid(y, m, d) ? toIso(y, m, d) : undefined;
}

export interface ImportOptions { targets: ColumnTarget[]; order: DateOrder; /** νόμισμα του χρήστη, όταν το αρχείο δεν γράφει */ currency: string; now: number; quantityLabel: string }
export interface ImportPlan { items: Item[]; /** ήδη στη βιβλιοθήκη */ existing: Item[]; /** γραμμές χωρίς όνομα, μάρκα και μοντέλο, ή φάκελοι */ ignored: number }

export function planImport(table: ImportTable, library: Item[], o: ImportOptions): ImportPlan {
  const at = (row: string[], f: ColumnTarget) => o.targets.flatMap((t, i) => (t === f && row[i] ? [row[i]!] : []));
  const one = (row: string[], f: ImportField, max = 300) => (at(row, f)[0] ?? '').slice(0, max);
  const money = (row: string[], f: 'price' | 'value') => {
    const text = one(row, f), n = text ? parseAmount(text) : null;
    if (!n || n > 10_000_000) return undefined; // 0: «δεν συμπληρώθηκε»
    const code = one(row, 'currency').toUpperCase();
    return { amount: n, currency: CURRENCY_CODE.test(code) ? code : currenciesIn(text, o.currency)[0] ?? o.currency };
  };
  // φάκελοι σε στήλη είδους («Folder» / «Item»): δεν είναι προϊόντα
  const kind = table.headers.findIndex((_, i) => { const v = new Set(table.rows.map((r) => r[i]!.toLowerCase())); return v.has('folder') && v.has('item'); });
  const same = duplicates(library), room = roomLabeler(library.map((i) => i.room), table.rows.map((row) => one(row, 'room')));
  const plan: ImportPlan = { items: [], existing: [], ignored: 0 };
  for (const row of table.rows) {
    const name = one(row, 'name'), brand = one(row, 'brand'), model = one(row, 'model');
    if ((!name && !brand && !model) || (kind >= 0 && row[kind]!.toLowerCase() === 'folder')) { plan.ignored++; continue; }
    const categoryText = one(row, 'category'), named = categoryText ? CATEGORIES.find((c) => norm(c.label) === norm(categoryText))?.id ?? findCategory(categoryText).category : 'other';
    const category = named !== 'other' ? named : suggestCategory({ name, brand, model }, library) ?? 'other';
    const tags = [...at(row, 'tags').flatMap((t) => t.split(/[,;|]/)), named === 'other' ? categoryText : ''].map((t) => t.trim().slice(0, 40)).filter(Boolean);
    const price = money(row, 'price'), value = money(row, 'value'), months = Number.parseInt(one(row, 'warrantyMonths'), 10), quantity = Number.parseFloat(one(row, 'quantity'));
    const until = readDate(one(row, 'warrantyUntil'), o.order);
    const notes = [
      ...at(row, 'notes'),
      ...(quantity > 1 ? [`${o.quantityLabel}: ${quantity}`] : []),
      ...o.targets.flatMap((t, i) => (t === 'note' && row[i] ? [`${table.headers[i] || i + 1}: ${row[i]}`] : [])),
    ];
    const item: Item = {
      ...emptyItem(o.now), name, brand, model, serial: one(row, 'serial'), category, room: room(one(row, 'room')),
      tags: [...new Set(tags)].slice(0, 30), notes: [...new Set(notes)].join('\n').slice(0, 20_000),
      purchase: { date: readDate(one(row, 'date'), o.order), store: one(row, 'store') || undefined, price: price?.amount, currency: price?.currency },
      // χωρίς εγγύηση στο αρχείο δεν υποθέτουμε καμία: θα έφερνε ψεύτικες υπενθυμίσεις
      warranty: until ? { until } : months > 0 && months <= 600 ? { months } : {},
      ...(value ? { insurance: { value: value.amount, currency: value.currency } } : {}),
      ean: one(row, 'ean', 20) || undefined,
    };
    (same(item) ? plan.existing : plan.items).push(item);
  }
  return plan;
}

/** Ίδιος σειριακός, ή ίδιο όνομα, μάρκα και μοντέλο. Μόνο απέναντι στη βιβλιοθήκη: δύο ίδιες καρέκλες στο αρχείο είναι δύο. */
function duplicates(library: Item[]): (i: Item) => boolean {
  const flat = (s: string) => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
  const identity = (i: Item) => [i.name, i.brand, i.model].map(flat).join('|');
  const serials = new Set(library.map((i) => flat(i.serial)).filter(Boolean)), names = new Set(library.map(identity));
  return (i) => (flat(i.serial) ? serials.has(flat(i.serial)) : names.has(identity(i)));
}
