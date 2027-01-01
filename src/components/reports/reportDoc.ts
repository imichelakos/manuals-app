/** Οι αναφορές ως έγγραφα: PDF και CSV, στη γλώσσα της εφαρμογής (domain/report: τι περιέχουν). */
import { csvBlob } from '@/components/csvBlob';
import { goneLabel } from '@/components/item/goneText';
import { taskKindLabel } from '@/components/tasks/taskText';
import { currencyOf, DEFAULT_CURRENCY } from '@/domain/currency';
import type { CsvCell } from '@/domain/csv';
import type { IsoDate } from '@/domain/dates';
import { displayName, hasReceipt, type Item } from '@/domain/model';
import { saleCurrency, type AnnualReport, type Report, type Sale } from '@/domain/report';
import { spendByYear, yearSeries } from '@/domain/stats';
import type { HistoryRow, Task } from '@/domain/task';
import { fmtDate, fmtMoney, getLang, t, tn, yearsText } from '@/i18n';
import type { PdfAppendix, PdfBlock, PdfSpec } from '@/services/pdf/writer';
import { amountsOf, amountsText, columnLabel, columnWeight, csvCells, pdfCell, type Amounts } from './columns';

const nameOf = (i: Item) => displayName(i) || t('Χωρίς όνομα');
/** μάρκα και μοντέλο, όταν το όνομα είναι άλλο */
const modelOf = (i: Item) => (i.name.trim() ? [i.brand, i.model].filter(Boolean).join(' ') : '');
const lines = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join('\n') || '—';

const priceOf = (i: Item): Amounts => (i.purchase.price !== undefined ? [{ cost: i.purchase.price, currency: currencyOf(i.purchase) }] : []);
const workCost = (h: HistoryRow): Amounts => (h.entry.cost !== undefined ? [{ cost: h.entry.cost, currency: h.entry.currency ?? DEFAULT_CURRENCY }] : []);
const proceeds = (i: Item): Amounts => (i.gone?.amount !== undefined ? [{ cost: i.gone.amount, currency: saleCurrency(i) }] : []);
const section = (text: string, table: Omit<Extract<PdfBlock, { type: 'table' }>, 'type'>): PdfBlock[] => (table.rows.length ? [{ type: 'heading', text }, { type: 'table', ...table }] : []);

/* ---------- έτος ---------- */

/** Σε τι αφορούσε μια εργασία: προϊόν, αλλιώς χώρος. */
const placeOf = (x: Task, all: Item[]) => { const i = all.find((k) => k.id === x.itemId); return i ? nameOf(i) : x.room; };
export const annualTitle = (year: number): string => t('Ετήσια αναφορά {year}', { year });

/** Αγορές, εργασίες και σύνολα του έτους· τα νομίσματα δεν προστίθενται μεταξύ τους. */
export function annualTotals(r: AnnualReport): { bought: string; repairs: string; maintenance: string; total: string; sold: string } {
  const bought = r.bought.flatMap(priceOf), of = (k: Task['kind']) => r.work.filter((h) => h.task.kind === k).flatMap(workCost);
  return { bought: amountsText(bought), repairs: amountsText(of('repair')), maintenance: amountsText(of('maintenance')), total: amountsText([...bought, ...r.work.flatMap(workCost)]), sold: amountsText(r.left.flatMap(proceeds)) };
}

const COMPARED_YEARS = 5;
/** Τα έξοδα του έτους δίπλα στα προηγούμενα, σε ένα νόμισμα. */
function yearsBlock(r: AnnualReport, all: Item[], tasks: Task[], currency: string): PdfBlock[] {
  const years = yearSeries(spendByYear(all, tasks, currency).years, COMPARED_YEARS, r.year);
  if (years.length < 2) return [];
  return [{ type: 'heading', text: t('Έξοδα ανά έτος, {c}', { c: currency }) }, { type: 'columns', series: [t('Αγορές'), t('Επισκευές'), t('Συντηρήσεις')],
    groups: years.map((y) => ({ label: String(y.year), parts: [y.purchases, y.repairs, y.maintenance], total: fmtMoney(y.total, currency) })) }];
}

export function annualSpec(r: AnnualReport, all: Item[], tasks: Task[], currency: string, today: IsoDate): PdfSpec {
  const title = annualTitle(r.year), sum = annualTotals(r), date = { title: t('Ημερομηνία'), width: 0.2 }, money = (text: string) => ({ title: text, width: 0.2, right: true });
  const rows = ([[t('Αγορές'), sum.bought], [t('Επισκευές'), sum.repairs], [t('Συντηρήσεις'), sum.maintenance], [t('Σύνολο εξόδων'), sum.total], [t('Έσοδα από πωλήσεις'), sum.sold]] as [string, string][]).filter(([, v]) => v);
  const blocks: PdfBlock[] = [
    // το τρέχον έτος δεν έχει τελειώσει: φαίνεται έως πότε φτάνει
    { type: 'title', text: title, sub: String(r.year) === today.slice(0, 4) ? t('Έως {date}', { date: fmtDate(today) }) : undefined },
    ...(rows.length ? [{ type: 'heading', text: t('Σύνοψη') } as const, { type: 'rows', rows } as const] : []),
    ...yearsBlock(r, all, tasks, currency),
    ...section(t('Αγορές'), { columns: [date, { title: t('Προϊόν'), width: 0.6 }, money(t('Τιμή'))],
      rows: r.bought.map((i) => [fmtDate(i.purchase.date!), lines(nameOf(i), modelOf(i), i.purchase.store), amountsText(priceOf(i)) || '—']), total: [t('Σύνολο'), '', sum.bought || '—'] }),
    ...section(t('Συντηρήσεις και επισκευές'), { columns: [date, { title: t('Τι'), width: 0.6 }, money(t('Κόστος'))],
      rows: r.work.map((h) => [fmtDate(h.entry.date), lines(h.task.title, [taskKindLabel(h.task.kind), placeOf(h.task, all)].filter(Boolean).join(' · '), h.entry.note), amountsText(workCost(h)) || '—']), total: [t('Σύνολο'), '', amountsText(r.work.flatMap(workCost)) || '—'] }),
    ...section(t('Εγγυήσεις με λήξη μέσα στο έτος'), { columns: [date, { title: t('Προϊόν'), width: 0.8 }], rows: r.warranties.map((w) => [fmtDate(w.until), lines(nameOf(w.item), modelOf(w.item))]) }),
    ...section(t('Όσα έφυγαν'), { columns: [date, { title: t('Προϊόν'), width: 0.6 }, money(t('Ποσό'))], rows: r.left.map((i) => [fmtDate(i.gone!.date), lines(nameOf(i), goneLabel(i.gone!.how)), amountsText(proceeds(i)) || '—']) }),
  ];
  return { title, lang: getLang(), blocks, appendix: [], footer: title };
}

/** Μία γραμμή για κάθε κίνηση: ταξινομείται και αθροίζεται εύκολα στο Excel. */
export function annualCsv(r: AnnualReport, all: Item[]): Blob {
  const row = (date: IsoDate, kind: string, what: string, where: string, a: Amounts, note: string): CsvCell[] => [date, kind, what, where, a[0]?.cost, a[0]?.currency, note];
  const rows = [
    ...r.bought.map((i) => row(i.purchase.date!, t('Αγορά'), nameOf(i), i.purchase.store ?? '', priceOf(i), '')),
    ...r.work.map((h) => row(h.entry.date, taskKindLabel(h.task.kind), h.task.title, placeOf(h.task, all), workCost(h), h.entry.note)),
    ...r.left.map((i) => row(i.gone!.date, goneLabel(i.gone!.how), nameOf(i), '', proceeds(i), '')),
  ].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return csvBlob([[t('Ημερομηνία'), t('Είδος'), t('Τι'), t('Πού'), t('Ποσό'), t('Νόμισμα'), t('Σημείωση')], ...rows]);
}

/* ---------- πωλήσεις ---------- */

export const salesTitle = (year: number): string => t('Πωλήσεις {year}', { year });
const signed = (n: number, currency: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtMoney(Math.abs(n), currency)}`;
export const salesTotal = (sales: Sale[]): string => amountsText(sales.flatMap((s) => proceeds(s.item)));

export function salesSpec(sales: Sale[], year: number, today: IsoDate, files: PdfAppendix[]): PdfSpec {
  const title = salesTitle(year);
  const blocks: PdfBlock[] = [
    { type: 'title', text: title, sub: fmtDate(today) },
    { type: 'table',
      columns: [{ title: t('Προϊόν'), width: 0.28 }, { title: t('Αγορά'), width: 0.18 }, { title: t('Πώληση'), width: 0.18 }, { title: t('Κατοχή'), width: 0.12 }, { title: t('Απόδειξη'), width: 0.1 }, { title: t('Διαφορά'), width: 0.14, right: true }],
      rows: sales.map(({ item: i, held, difference }) => [
        lines(nameOf(i), modelOf(i), i.serial && `S/N ${i.serial}`), lines(i.purchase.date && fmtDate(i.purchase.date), amountsText(priceOf(i))), lines(fmtDate(i.gone!.date), amountsText(proceeds(i))),
        held === null ? '—' : yearsText(held), hasReceipt(i) ? t('Ναι') : t('Όχι'), difference === null ? '—' : signed(difference, saleCurrency(i))]) },
    { type: 'rows', rows: [[t('Σύνολο πωλήσεων'), salesTotal(sales) || '—']] },
    ...(files.length ? [{ type: 'heading', text: t('Συνημμένα') } as const, { type: 'text', text: files.map((f) => f.caption).join('\n') } as const] : []),
    { type: 'note', text: t('Στοιχεία όπως τα έγραψε ο κάτοχος. Δεν είναι φορολογικός υπολογισμός: οι κανόνες διαφέρουν ανά χώρα.') },
  ];
  return { title, lang: getLang(), blocks, appendix: files, footer: title };
}
export const salesCsv = (sales: Sale[]): Blob => csvBlob([
  [t('Προϊόν'), t('Μάρκα'), t('Μοντέλο'), t('Σειριακός αριθμός'), t('Ημερομηνία αγοράς'), t('Τιμή αγοράς'), t('Νόμισμα'), t('Ημερομηνία πώλησης'), t('Ποσό πώλησης'), t('Νόμισμα'), t('Χρόνια κατοχής'), t('Διαφορά'), t('Απόδειξη')],
  ...sales.map(({ item: i, held, difference }): CsvCell[] => [nameOf(i), i.brand, i.model, i.serial, i.purchase.date, i.purchase.price, i.purchase.price === undefined ? undefined : currencyOf(i.purchase),
    i.gone!.date, i.gone!.amount, i.gone!.amount === undefined ? undefined : saleCurrency(i), held === null ? undefined : Math.round(held * 10) / 10, difference ?? undefined, hasReceipt(i) ? t('Ναι') : t('Όχι')]),
]);

/* ---------- του χρήστη ---------- */

const LANDSCAPE_FROM = 6;
export function customSpec(r: Report, items: Item[], tasks: Task[], today: IsoDate): PdfSpec {
  const weight = r.columns.reduce((n, c) => n + columnWeight(c), 0), sums = r.columns.map((c) => { const all = items.map((i) => amountsOf(i, c, tasks)); return all.some((a) => a === null) ? '' : amountsText(all.flatMap((a) => a ?? [])); });
  const money = (i: number) => items.length > 0 && amountsOf(items[0]!, r.columns[i]!, tasks) !== null;
  const starred = r.columns.includes('value') && items.some((i) => pdfCell(i, 'value', tasks, today).endsWith('*'));
  const blocks: PdfBlock[] = [
    { type: 'title', text: r.name, sub: [fmtDate(today), tn(items.length, '{n} προϊόν', '{n} προϊόντα')].join(' · ') },
    { type: 'table', columns: r.columns.map((c, i) => ({ title: columnLabel(c), width: columnWeight(c) / weight, right: money(i) })), rows: items.map((i) => r.columns.map((c) => pdfCell(i, c, tasks, today))),
      ...(sums.some(Boolean) ? { total: sums.map((s, i) => s || (i === 0 ? t('Σύνολο') : '')) } : {}) },
    ...(starred ? [{ type: 'note', text: t('* Τιμή αγοράς.') } as const] : []),
  ];
  return { title: r.name, lang: getLang(), blocks, appendix: [], footer: r.name, landscape: r.columns.length >= LANDSCAPE_FROM };
}
export const customCsv = (r: Report, items: Item[], tasks: Task[], today: IsoDate): Blob => csvBlob([
  r.columns.flatMap((c): CsvCell[] => (c === 'price' || c === 'value' || c === 'cost' ? [columnLabel(c), t('Νόμισμα')] : [columnLabel(c)])),
  ...items.map((i) => r.columns.flatMap((c) => csvCells(i, c, tasks, today))),
]);
