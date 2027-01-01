/**
 * Τα είδη ενός παραστατικού: όνομα, κωδικός (SKU), ποσότητα, τιμή. Ο ίδιος πίνακας έρχεται σε δύο μορφές — όλο το είδος σε μία
 * γραμμή, ή κάθε κελί σε δική του γραμμή (ηλεκτρονικά PDF). ΜΟΝΟ προτάσεις: τις επιβεβαιώνει ο χρήστης (απόφαση 1/1/2027).
 *
 * Το SKU είναι ο κωδικός του προϊόντος στο κατάστημα, ίδιος σε όλα τα τεμάχια: δεν μπαίνει ποτέ ως σειριακός αριθμός.
 * Η επέκταση εγγύησης ή προστασία που πουλήθηκε μαζί («Protection Plus») ανήκει στο προϊόν ακριβώς από πάνω της.
 */
import { columnFields, receiptWords } from './lexicon';
import { addedTaxRate } from './receiptTax';
import { amountsOf, isTotalOrTax, letters, starts, stripAmounts, tokensOf } from './receiptText';
import { latin, norm, words } from './text';

export type ReceiptItemKind = 'product' | 'protection' | 'service';
export interface ReceiptItem {
  name: string;
  kind: ReceiptItemKind;
  sku?: string;
  /** κωδικοί που γράφονται ρητά ως σειριακοί δεν μπαίνουν εδώ (domain/receiptFields serials) */
  quantity: number;
  /** τιμή ενός τεμαχίου, όπως πληρώθηκε (με τον φόρο) */
  price?: number;
  /** η τιμή του παραστατικού, όταν είναι χωρίς φόρο (domain/receiptTax) */
  net?: number;
  /** θέση του προϊόντος στο οποίο ανήκει η προστασία */
  of?: number;
}

const MAX_ITEMS = 30;
const protection = starts(receiptWords('protection'));
const heading = starts(receiptWords('notStore'));
const service = starts(receiptWords('service'));
/** «SKU: X», «Κωδικός: X», «Art.-Nr. X» */
const SKU = new RegExp(`(?<![\\p{L}\\p{N}])(?:${receiptWords('sku').join('|')})\\s*[.:#]?\\s*([\\p{L}\\p{N}][\\p{L}\\p{N}._/-]{2,39})`, 'iu');
const QTY = /(?:^|\s)(?:x\s?(\d{1,3})|(\d{1,3})(?:[.,]0{1,3})?\s?(?:x|τεμ\p{L}*|τμχ|pcs?|stk|pz|uds?|×)?)\.?\s*$/iu;
const title = (s: string) => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const TITLES = () => columnFields();
/** τίτλοι στηλών που δεν είναι πεδία εισαγωγής: «Qty», «SKU», «Subtotal», «Σύνολο» */
const HEADERS = new Set(receiptWords('header').map(title));
/** γραμμή μόνο από τίτλους στηλών: ένας ανά γραμμή, ή όλοι μαζί */
function isHeader(line: string): boolean {
  if (/\d/.test(line)) return false;
  const one = title(line), all = one.split(' ');
  if (HEADERS.has(one) || TITLES().has(one)) return true;
  return all.length >= 2 && all.filter((w) => HEADERS.has(w) || TITLES().has(w)).length / all.length >= 0.6;
}

/** Ο πίνακας έχει στήλη ποσότητας. */
const hasQuantity = (rows: string[]) => rows.some((l) => isHeader(l) && [title(l), ...title(l).split(' ')].some((w) => TITLES().get(w) === 'quantity' || QUANTITY.has(w)));
const QUANTITY = new Set(['qty', 'qte', 'qta', 'cant', 'ποσ', 'τεμ']);
/** «Βραστήρας 1 124,00»: με στήλη ποσότητας είναι ένα τεμάχιο των 124 €, όχι 1.124 € (γαλλική γραφή χιλιάδων). */
const splitQuantity = (row: string) => row.replace(/^(\D*(?:.*\D)?)(?<![\d.,])(\d{1,3}) (\d{3}[.,]\d{2})(?!\d)/u, (all, before: string, q: string, amount: string) => (/(?:^|\s)\d{1,3}\s*$/.test(before) || amountsOf(before).length ? all : `${before}${q}  ${amount}`));

interface Draft { text: string[]; sku?: string; qty?: number; amounts: number[] }
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s|·•*#:;,.-]+|[\s|·•*#:;,-]+$/g, '').trim();

export function receiptItems(text: string): ReceiptItem[] {
  const rows = text.split(/\r?\n/).map((l) => l.replace(/[\t ]+/g, ' ').trim()).filter(Boolean);
  // χωρίς τίτλους στηλών (ταμειακή απόδειξη) ο πίνακας δεν ξεχωρίζει από την κεφαλίδα: αρχίζει στη γραμμή πριν από το πρώτο ποσό
  const amountAt = rows.findIndex((l) => amountsOf(l).length > 0);
  // οι τελευταίοι τίτλοι πριν από το πρώτο ποσό: πιο πάνω, «Name:» ή «Address:» είναι στοιχεία του πελάτη
  const first = rows.slice(0, Math.max(0, amountAt)).findLastIndex(isHeader);
  // (η περιγραφή μπορεί να είναι στην προηγούμενη γραμμή, αν αυτή δεν ανήκει στην κεφαλίδα)
  const before = rows[amountAt - 1];
  const start = first >= 0 ? first : Math.max(0, amountAt - (before && !/\d/.test(before) && letters(before) >= 3 && !heading(before) ? 1 : 0));
  const done: Draft[] = [];
  let cur: Draft = { text: [], amounts: [] };
  const close = () => { if (cur.text.length && cur.amounts.length) done.push(cur); cur = { text: [], amounts: [] }; };
  const counted = first >= 0 && hasQuantity(rows.slice(0, first + 1).slice(-8));
  for (const line of amountAt < 0 ? [] : rows.slice(start)) {
    const row = counted ? splitQuantity(line) : line;
    // «Subtotal» είναι και τίτλος στήλης και τέλος των ειδών: μόνο του, μετά από είδη, είναι το τέλος
    const begun = done.length > 0 || cur.amounts.length > 0;
    if (isHeader(row) && !(begun && isTotalOrTax(row) && title(row).split(' ').length < 3)) continue;
    const sku = row.match(SKU);
    // γραμμή με κωδικό δεν είναι σύνολο, ακόμη κι αν ο κωδικός περιέχει «HT» ή «TOTAL»
    if (!sku && isTotalOrTax(row)) {
      close();
      if (done.length) break;
      continue;
    }
    let rest = stripAmounts(sku ? row.replace(sku[0], ' ') : row);
    const amounts = amountsOf(sku ? row.replace(sku[0], ' ') : row);
    // ποσότητα: πριν από τα ποσά, ή μόνη της στη γραμμή
    const qty = amounts.length || !letters(rest) || /^\D{0,4}\d{1,3}\s?(?:x|τεμ|τμχ|pcs)/iu.test(rest) ? rest.match(QTY) : null;
    if (qty) rest = rest.slice(0, qty.index);
    // barcode ή μακρύς αριθμητικός κωδικός στο τέλος της περιγραφής, ή μόνος του
    const code = rest.match(/(?:^|\s)(\d{8,14})\s*$/);
    if (code) rest = rest.slice(0, code.index);
    const name = tidy(rest);
    const named = letters(name) >= 3;
    // νέο όνομα μετά από ποσά: επόμενο είδος
    if (named && cur.amounts.length) close();
    if (named) cur.text.push(name);
    if (!cur.text.length) continue;
    cur.sku ??= sku?.[1] ?? code?.[1];
    if (qty && cur.qty === undefined) cur.qty = Number(qty[1] ?? qty[2]) || undefined;
    cur.amounts.push(...amounts);
  }
  close();
  const out: ReceiptItem[] = [];
  let product = -1;
  for (const d of done.slice(0, MAX_ITEMS)) {
    const name = d.text.join(' ').slice(0, 200), kind: ReceiptItemKind = service(name) ? 'service' : protection(name) ? 'protection' : 'product';
    const quantity = d.qty ?? 1, last = d.amounts.at(-1)!;
    // μονάδα: το ποσό που επί την ποσότητα δίνει κάποιο άλλο· αλλιώς το τελευταίο ποσό είναι της γραμμής
    const unit = quantity > 1 ? d.amounts.find((a) => d.amounts.some((b) => b !== a && Math.abs(a * quantity - b) < 0.02)) ?? Math.round((last / quantity) * 100) / 100 : last;
    if (kind === 'product') product = out.length;
    out.push({ name, kind, sku: d.sku, quantity, price: unit, ...(kind === 'protection' && product >= 0 ? { of: product } : {}) });
  }
  const rate = addedTaxRate(text, out.reduce((n, i) => n + (i.price ?? 0) * i.quantity, 0));
  return rate === null ? out : out.map((i) => (i.price === undefined ? i : { ...i, net: i.price, price: Math.round(i.price * (1 + rate) * 100) / 100 }));
}

/** Ποιο είδος είναι το προϊόν της καρτέλας· -1: κανένα δεν μοιάζει αρκετά. */
export function matchItem(items: ReceiptItem[], p: { name: string; brand: string; model: string }): number {
  const mine = [...new Set(words(norm(`${p.brand} ${p.model} ${p.name}`)).map(latin))];
  if (!mine.length) return -1;
  const scores = items.map((i) => { const w = new Set(tokensOf(i.name)); return i.kind === 'product' ? mine.filter((x) => w.has(x)).length : 0; });
  const best = Math.max(0, ...scores), at = scores.indexOf(best);
  // δύο εξίσου καλά: δεν μαντεύουμε
  return best > 0 && best / mine.length >= 0.5 && scores.filter((s) => s === best).length === 1 ? at : -1;
}

/** «SHELLY PLUG M GEN3 WHITE» → «Shelly Plug M Gen3 White»· όνομα με ήδη πεζά μένει όπως είναι. */
export const readableName = (s: string): string =>
  /\p{Ll}/u.test(s) ? s : s.split(' ').map((w) => (!/^\p{L}{3,}\d{0,2}$/u.test(w) ? w : w.charAt(0) + w.slice(1).toLocaleLowerCase())).join(' ');
