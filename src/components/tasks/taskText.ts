/** Οι εργασίες με λόγια, ίδια σε κάθε οθόνη. */
import { dueIn, isOpen, sumCosts, type Task, type TaskKind } from '@/domain/task';
import { displayName, type Item } from '@/domain/model';
import { today } from '@/domain/dates';
import { fmtDate, fmtMoney, t, tn } from '@/i18n';

export const taskKindLabel = (k: TaskKind): string => (k === 'repair' ? t('Επισκευή') : t('Συντήρηση'));
export const repeatText = (months: number): string => (months === 12 ? t('Κάθε χρόνο') : tn(months, 'Κάθε μήνα', 'Κάθε {n} μήνες'));
export const costText = (list: { cost?: number; currency?: string }[]): string => sumCosts(list).map(([c, n]) => fmtMoney(n, c)).join(' + ');

/** Πότε: «πριν 5 ημέρες», «σήμερα», ημερομηνία, ή τι ισχύει χωρίς ημερομηνία. */
export function dueText(task: Task): { text: string; late: boolean } {
  const left = dueIn(task, today());
  if (left === null) return { text: !isOpen(task) ? t('Έγινε') : task.kind === 'repair' ? t('Σε εξέλιξη') : t('Χωρίς ημερομηνία'), late: false };
  return left < 0 ? { text: tn(-left, 'πριν {n} ημέρα', 'πριν {n} ημέρες'), late: true } : { text: left === 0 ? t('σήμερα') : fmtDate(task.due!), late: left === 0 };
}
/** Σε τι αφορά: προϊόν, χώρος ή τίποτα. */
export function placeText(task: Task, items: Item[]): string {
  if (!task.itemId) return task.room;
  const item = items.find((i) => i.id === task.itemId);
  return item ? displayName(item) || t('Χωρίς όνομα') : t('Το προϊόν διαγράφηκε');
}
