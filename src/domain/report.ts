/**
 * Αναφορές για όλο το σπίτι: τι έγινε μέσα σε ένα έτος, τι πουλήθηκε, και όσες φτιάχνει ο χρήστης (στήλες, φίλτρα, σειρά), που
 * αποθηκεύονται ως εγγραφές. Εδώ μόνο ποια στοιχεία μπαίνουν· τα κείμενα και η μορφή είναι στο components/reports.
 */
import { z } from 'zod';
import { CATEGORY_IDS } from './categories';
import { currencyOf } from './currency';
import { daysBetween, type IsoDate } from './dates';
import { GROUP_IDS } from './groups';
import { missingKinds } from './missing';
import { idSchema, newId, short, type Item } from './model';
import { buildIndex, NO_FILTERS, search, type SearchLanguage } from './search';
import { historyOf, type HistoryRow, type Task } from './task';
import { warrantyUntil } from './warranty';

export const reportColumns = ['name', 'brand', 'model', 'serial', 'category', 'room', 'bought', 'store', 'price', 'value', 'cost', 'warranty', 'receipt', 'manual', 'tags'] as const;
export type ReportColumn = (typeof reportColumns)[number];
export const reportSorts = ['name', 'brand', 'bought', 'warranty', 'recent'] as const;
export type ReportSort = (typeof reportSorts)[number];
/** Περισσότερες δεν διαβάζονται σε σελίδα A4, ούτε οριζόντια· στο CSV δεν υπάρχει όριο. */
export const MAX_PDF_COLUMNS = 10;

const yesNo = z.enum(['any', 'yes', 'no']), words = z.array(z.string().max(300)).max(500);
export const reportSchema = z.object({
  id: idSchema,
  type: z.literal('report'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  name: short,
  columns: z.array(z.enum(reportColumns)).max(reportColumns.length),
  sort: z.enum(reportSorts),
  /** και όσα δεν έχει πια ο χρήστης */
  withGone: z.boolean(),
  filters: z.object({
    categories: z.array(z.enum(CATEGORY_IDS)), warranty: z.array(z.enum(['none', 'active', 'expiring', 'expired'])), manual: yesNo, receipt: yesNo,
    paper: z.enum(['any', 'kept', 'recycled']), groups: z.array(z.enum(GROUP_IDS)), brands: words, rooms: words, tags: words, missing: z.array(z.enum(missingKinds)),
  }),
  attachments: z.undefined().optional(), // δεν έχει αρχεία
});
export type Report = z.infer<typeof reportSchema>;
export const emptyReport = (now: number = Date.now()): Report =>
  ({ id: newId(), type: 'report', createdAt: now, updatedAt: now, name: '', columns: ['name', 'brand', 'model', 'bought', 'price'], sort: 'name', withGone: false, filters: NO_FILTERS });

/** Τα προϊόντα της αναφοράς, με τους ίδιους κανόνες φίλτρων και σειράς που έχει η Βιβλιοθήκη. */
export const reportItems = (r: Pick<Report, 'filters' | 'sort' | 'withGone'>, all: Item[], today: IsoDate, language: SearchLanguage): Item[] =>
  search(buildIndex(r.withGone ? all : all.filter((i) => !i.gone), language), { query: '', filters: r.filters, sort: r.sort, today });

const inYear = (date: IsoDate | null | undefined, year: number): boolean => !!date && Number(date.slice(0, 4)) === year;

export interface AnnualReport { year: number; bought: Item[]; work: HistoryRow[]; /** εγγυήσεις με λήξη μέσα στο έτος */ warranties: { item: Item; until: IsoDate }[]; left: Item[] }
/** Όλα παλιότερα πρώτα. */
export function annualReport(all: Item[], tasks: Task[], year: number): AnnualReport {
  const by = (date: (i: Item) => string) => (a: Item, b: Item) => date(a).localeCompare(date(b));
  return {
    year,
    bought: all.filter((i) => inYear(i.purchase.date, year)).sort(by((i) => i.purchase.date!)),
    work: historyOf(tasks).filter((h) => inYear(h.entry.date, year)).reverse(),
    warranties: all.flatMap((item) => { const until = warrantyUntil(item); return !item.gone && until && inYear(until, year) ? [{ item, until }] : []; }).sort((a, b) => a.until.localeCompare(b.until)),
    left: all.filter((i) => inYear(i.gone?.date, year)).sort(by((i) => i.gone!.date)),
  };
}
/** Έτη στα οποία αγοράστηκε, έγινε ή έφυγε κάτι, νεότερο πρώτα. */
export function reportYears(all: Item[], tasks: Task[]): number[] {
  const dates = [...all.flatMap((i) => [i.purchase.date, i.gone?.date]), ...tasks.flatMap((x) => x.done.map((d) => d.date))];
  return [...new Set(dates.flatMap((d) => (d ? [Number(d.slice(0, 4))] : [])))].sort((a, b) => b - a);
}

/**
 * Μια πώληση, με όσα συνήθως ζητά ένας λογιστής. Δεν λέει αν οφείλεται φόρος: οι κανόνες διαφέρουν ανά χώρα.
 */
export interface Sale {
  item: Item;
  /** χρόνια από την αγορά έως την πώληση· null: χωρίς ημερομηνία αγοράς */
  held: number | null;
  /** πώληση μείον αγορά· null όταν λείπει κάποιο ποσό ή τα νομίσματα διαφέρουν */
  difference: number | null;
}
export function salesOf(all: Item[], year: number): Sale[] {
  return all.filter((i) => i.gone?.how === 'sold' && inYear(i.gone.date, year)).sort((a, b) => a.gone!.date.localeCompare(b.gone!.date)).map((item) => {
    const g = item.gone!, { price, date } = item.purchase, days = date ? daysBetween(date, g.date) : null;
    const same = price !== undefined && g.amount !== undefined && currencyOf(item.purchase) === saleCurrency(item);
    return { item, held: days !== null && days >= 0 ? days / 365.25 : null, difference: same ? Math.round((g.amount! - price) * 100) / 100 : null };
  });
}
export const saleCurrency = (i: Item): string => i.gone?.currency ?? currencyOf(i.purchase);
export const saleYears = (all: Item[]): number[] => [...new Set(all.flatMap((i) => (i.gone?.how === 'sold' ? [Number(i.gone.date.slice(0, 4))] : [])))].sort((a, b) => b - a);
