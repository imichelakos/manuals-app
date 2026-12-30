/** Στήλες των αναφορών του χρήστη: πώς γράφεται κάθε στοιχείο στο PDF και στο CSV (στο CSV τα ποσά μένουν αριθμοί). */
import { categoryById } from '@/domain/categories';
import { statedValue } from '@/domain/coverage';
import { currencyOf, DEFAULT_CURRENCY } from '@/domain/currency';
import type { CsvCell } from '@/domain/csv';
import type { IsoDate } from '@/domain/dates';
import { displayName, hasDigitalManual, hasReceipt, type Item } from '@/domain/model';
import type { ReportColumn, ReportSort } from '@/domain/report';
import { sumCosts, type Task } from '@/domain/task';
import { warrantyInfo } from '@/domain/warranty';
import { fmtDate, fmtMoney, t } from '@/i18n';

export const columnLabel = (c: ReportColumn): string => ({
  name: t('Προϊόν'), brand: t('Μάρκα'), model: t('Μοντέλο'), serial: t('Σειριακός αριθμός'), category: t('Κατηγορία'), room: t('Χώρος'), bought: t('Ημερομηνία αγοράς'), store: t('Κατάστημα'),
  price: t('Τιμή αγοράς'), value: t('Αξία σήμερα'), cost: t('Συνολικό κόστος'), warranty: t('Εγγύηση έως'), receipt: t('Παραστατικό'), manual: t('Ψηφιακό εγχειρίδιο'), tags: t('Ετικέτες'),
})[c];
export const reportSortLabel = (s: ReportSort): string => ({ name: t('Όνομα'), brand: t('Μάρκα'), bought: t('Ημερομηνία αγοράς'), warranty: t('Λήξη εγγύησης'), recent: t('Τελευταία αλλαγή') })[s];

/** σχετικό πλάτος στο PDF */
export const columnWeight = (c: ReportColumn): number => ({ name: 2.2, brand: 1.2, model: 1.4, serial: 1.5, category: 1.4, room: 1.1, bought: 1.2, store: 1.3, price: 1.6, value: 1.7, cost: 1.6, warranty: 1.2, receipt: 0.9, manual: 0.9, tags: 1.3 })[c];

export type Amounts = { cost: number; currency: string }[];
export const amountsText = (list: Amounts): string => sumCosts(list).map(([c, n]) => fmtMoney(n, c)).join(' + ');

/** Τα ποσά μιας στήλης ποσού· null: η στήλη δεν είναι ποσό. */
export function amountsOf(i: Item, c: ReportColumn, tasks: Task[]): Amounts | null {
  const price: Amounts = i.purchase.price !== undefined ? [{ cost: i.purchase.price, currency: currencyOf(i.purchase) }] : [];
  if (c === 'price') return price;
  if (c === 'value') { const v = i.gone ? null : statedValue(i); return v ? [{ cost: v.amount, currency: v.currency }] : []; } // ό,τι έφυγε δεν έχει αξία σήμερα
  if (c === 'cost') return [...price, ...tasks.filter((x) => x.itemId === i.id).flatMap((x) => x.done.flatMap((d) => (d.cost === undefined ? [] : [{ cost: d.cost, currency: d.currency ?? DEFAULT_CURRENCY }])))];
  return null;
}

function plain(i: Item, c: ReportColumn, today: IsoDate): { text: string; date?: IsoDate } {
  const day = (d: IsoDate | null | undefined) => (d ? { text: fmtDate(d), date: d } : { text: '' });
  const yes = (v: boolean) => ({ text: v ? t('Ναι') : t('Όχι') });
  switch (c) {
    case 'name': return { text: displayName(i) || t('Χωρίς όνομα') };
    case 'brand': return { text: i.brand };
    case 'model': return { text: i.model };
    case 'serial': return { text: i.serial };
    case 'category': return { text: t(categoryById(i.category).label) };
    case 'room': return { text: i.room };
    case 'bought': return day(i.purchase.date);
    case 'store': return { text: i.purchase.store ?? '' };
    case 'warranty': return day(warrantyInfo(i, today).until);
    case 'receipt': return yes(hasReceipt(i));
    case 'manual': return yes(hasDigitalManual(i));
    case 'tags': return { text: i.tags.join(', ') };
    default: return { text: '' };
  }
}
export function pdfCell(i: Item, c: ReportColumn, tasks: Task[], today: IsoDate): string {
  const amounts = amountsOf(i, c, tasks);
  if (!amounts) return plain(i, c, today).text || '—';
  const star = c === 'value' && amounts.length > 0 && statedValue(i)?.source === 'purchase' ? ' *' : '';
  return amounts.length ? amountsText(amounts) + star : '—';
}
/** Κάθε ποσό σε δύο στήλες (ποσό, νόμισμα)· αν έχει πολλά νομίσματα, γράφεται ως κείμενο. */
export function csvCells(i: Item, c: ReportColumn, tasks: Task[], today: IsoDate): CsvCell[] {
  const amounts = amountsOf(i, c, tasks);
  if (!amounts) { const v = plain(i, c, today); return [v.date ?? v.text]; }
  const sums = sumCosts(amounts);
  return sums.length > 1 ? [amountsText(amounts), undefined] : [sums[0]?.[1], sums[0]?.[0]];
}
