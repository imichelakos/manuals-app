/** Από τα είδη ενός παραστατικού σε καρτέλες: συμπλήρωση όσων λείπουν σε αυτήν, νέες καρτέλες, προστασίες στην εγγύηση του προϊόντος τους. */
import { suggestCategory } from './categorySuggest';
import type { IsoDate } from './dates';
import { newId, newProduct, type Item, type WarrantyPart } from './model';
import { matchItem, readableName, type ReceiptItem } from './receiptItems';
import { norm } from './text';

/** of-N: προστασία για το είδος N */
export type Choice = 'this' | 'new' | 'skip' | `of-${number}`;
export interface ReceiptFacts { date?: IsoDate; store?: string; currency: string; /** μόνο όταν το παραστατικό έχει έναν */ serial?: string }

const same = (a: string, b: string) => norm(a) === norm(b) && norm(a) !== '';
/** Το είδος υπάρχει ήδη σε άλλη καρτέλα από την ίδια αγορά: το παραστατικό ξαναδιαβάστηκε ή μπήκε σε δύο καρτέλες. */
export const alreadyIn = (row: ReceiptItem, library: Item[], except: string, date: IsoDate | undefined): boolean =>
  library.some((i) => i.id !== except && i.purchase.date === date && (same(i.name, row.name) || (!!row.sku && i.sku === row.sku)));

export function defaultChoices(rows: ReceiptItem[], item: Item, library: Item[], date: IsoDate | undefined): Choice[] {
  const products = rows.flatMap((r, i) => (r.kind === 'product' ? [i] : [])), found = matchItem(rows, item);
  const mine = found >= 0 ? found : products.length === 1 ? products[0]! : -1; // ένα μόνο προϊόν: είναι αυτό
  const choices = rows.map((r, i): Choice => (r.kind !== 'product' ? 'skip' : i === mine ? 'this' : mine < 0 || alreadyIn(r, library, item.id, date) ? 'skip' : 'new'));
  return rows.map((r, i): Choice => (r.kind === 'protection' && r.of !== undefined && choices[r.of] !== 'skip' ? `of-${r.of}` : choices[i]!));
}

/** Περισσότερα τεμάχια σε μία καρτέλα: η τιμή όλων μαζί, ώστε η αξία να βγαίνει σωστή. */
const priceFor = (r: ReceiptItem, each: boolean) => (r.price === undefined ? undefined : each ? r.price : Math.round(r.price * r.quantity * 100) / 100);

const partsFor = (n: number, rows: ReceiptItem[], choices: Choice[], split: boolean[], currency: string, have: WarrantyPart[]): WarrantyPart[] =>
  rows.filter((_, i) => choices[i] === `of-${n}`).map((r) => ({ r, name: readableName(r.name) })).filter(({ name }) => !have.some((p) => same(p.name, name)))
    .map(({ r, name }) => { const price = priceFor(r, !!split[n]); return { id: newId(), name, kind: 'protection', ...(price === undefined ? {} : { price, currency }) }; });
const withParts = (i: Item, n: number, rows: ReceiptItem[], choices: Choice[], split: boolean[], currency: string): Item => {
  const have = i.warranty.parts ?? [], parts = [...have, ...partsFor(n, rows, choices, split, currency, have)].slice(0, 20);
  return parts.length ? { ...i, warranty: { ...i.warranty, parts } } : i;
};

/** Συμπληρώνει μόνο κενά πεδία· ό,τι έγραψε ο χρήστης μένει. `split`: μία καρτέλα για κάθε τεμάχιο, ανά είδος. */
export function fillFrom(i: Item, rows: ReceiptItem[], choices: Choice[], split: boolean[], f: ReceiptFacts): Item {
  const n = choices.indexOf('this'), row = rows[n];
  if (!row) return i;
  const p = i.purchase, priced = p.price === undefined && row.price !== undefined;
  return withParts({ ...i, sku: i.sku || row.sku, serial: i.serial || f.serial || '',
    purchase: { ...p, date: p.date ?? f.date, store: p.store || f.store, ...(priced ? { price: priceFor(row, !!split[n]), currency: f.currency } : {}) } }, n, rows, choices, split, f.currency);
}

/** Πόσες νέες καρτέλες θα γίνουν από ένα είδος. */
export const newCount = (r: ReceiptItem, c: Choice, split: boolean): number => (c === 'new' ? (split ? r.quantity : 1) : c === 'this' && split ? r.quantity - 1 : 0);

export function newItemsFrom(rows: ReceiptItem[], choices: Choice[], split: boolean[], f: ReceiptFacts, quantityLabel: string, library: Item[], now: number = Date.now()): Item[] {
  const brands = [...new Set(library.map((i) => i.brand.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  return rows.flatMap((row, n) => {
    const count = newCount(row, choices[n]!, !!split[n]), skipped = choices[n] === 'this' ? 1 : 0;
    if (!count) return [];
    const name = readableName(row.name), brand = brands.find((b) => norm(name).startsWith(`${norm(b)} `)) ?? '';
    const model = brand ? name.slice(brand.length).trim() : '';
    const category = suggestCategory({ name, brand, model }, library) ?? 'other';
    return Array.from({ length: count }, (_, k): Item => withParts({
      // ίδια τεμάχια: ο αριθμός τα ξεχωρίζει μέχρι να μπει χώρος ή σειριακός
      ...newProduct(now + n * 100 + k), name: split[n] && row.quantity > 1 ? `${name} (${k + 1 + skipped})` : name, brand, model, category, sku: row.sku,
      notes: !split[n] && row.quantity > 1 ? `${quantityLabel}: ${row.quantity}` : '',
      purchase: { date: f.date, store: f.store, price: priceFor(row, !!split[n]), currency: row.price === undefined ? undefined : f.currency },
    }, n, rows, choices, split, f.currency));
  });
}
