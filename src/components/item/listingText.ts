/**
 * Κείμενο αγγελίας από όσα ξέρει η καρτέλα, για οποιαδήποτε πλατφόρμα. Δεν βάζει ποτέ σειριακό, τι πλήρωσε ο χρήστης, από πού το
 * πήρε, κόστη ή ονόματα τεχνικών: η αγγελία είναι δημόσια.
 */
import { appraisalsOf } from '@/domain/appraisal';
import type { IsoDate } from '@/domain/dates';
import { hasDigitalManual, type Item } from '@/domain/model';
import { historyOf, type Task } from '@/domain/task';
import { warrantyInfo } from '@/domain/warranty';
import { fmtDate, fmtMoney, t } from '@/i18n';

export const conditions = ['new', 'likeNew', 'good', 'fair', 'parts'] as const;
export type Condition = (typeof conditions)[number];
export const conditionLabel = (c: Condition): string => ({
  new: t('Καινούργιο'), likeNew: t('Σαν καινούργιο'), good: t('Καλή κατάσταση'), fair: t('Με σημάδια χρήσης'), parts: t('Για επισκευή ή ανταλλακτικά'),
})[c];

export interface ListingOptions { condition: Condition; price: number | null; currency: string; receipt: boolean; repairs: boolean; appraisal: boolean; notes: string }

export const listingTitle = (i: Item): string => [i.name, [i.brand, i.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ').slice(0, 80);

export function listingBody(i: Item, tasks: Task[], o: ListingOptions, today: IsoDate): string {
  const w = warrantyInfo(i, today), year = i.purchase.date?.slice(0, 4), last = appraisalsOf(i)[0];
  const includes = [hasDigitalManual(i) && t('ψηφιακό εγχειρίδιο'), o.receipt && t('απόδειξη αγοράς')].filter(Boolean).join(', ');
  const done = o.repairs ? historyOf(tasks.filter((x) => x.itemId === i.id && x.kind === 'repair')).map((h) => `${h.task.title} (${h.entry.date.slice(0, 4)})`) : [];
  return [
    `${t('Κατάσταση')}: ${conditionLabel(o.condition)}`,
    year && t('Αγορά: {year}', { year }),
    (w.state === 'active' || w.state === 'expiring') && t('Εγγύηση έως {date}', { date: fmtDate(w.until!) }),
    includes && `${t('Περιλαμβάνει')}: ${includes}`,
    done.length > 0 && `${t('Επισκευές')}: ${done.join(', ')}`,
    o.appraisal && last && t('Εκτίμηση: {x} ({date})', { x: fmtMoney(last.amount, last.currency), date: fmtDate(last.date) }),
    o.notes.trim() && `\n${o.notes.trim()}`,
    o.price && `\n${t('Τιμή')}: ${fmtMoney(o.price, o.currency)}`,
  ].filter(Boolean).join('\n');
}
