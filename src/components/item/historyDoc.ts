/** Ιστορικό μιας συσκευής για αποστολή (αγοραστής, σέρβις, εγγύηση): PDF και CSV. Κόστη και τεχνικοί μόνο αν το ζητήσει ο χρήστης. */
import type { CsvCell } from '@/domain/csv';
import { csvBlob } from '@/components/csvBlob';
import type { IsoDate } from '@/domain/dates';
import { DEFAULT_CURRENCY } from '@/domain/currency';
import { displayName, type Item } from '@/domain/model';
import type { HistoryRow, Task } from '@/domain/task';
import { technicianNames, type Technician } from '@/domain/technician';
import { warrantyInfo } from '@/domain/warranty';
import { costText, repeatText, taskKindLabel } from '@/components/tasks/taskText';
import { fmtDate, getLang, t } from '@/i18n';
import type { StoredAppendix } from '@/services/pdf/build';
import type { PdfAppendix, PdfBlock, PdfSpec } from '@/services/pdf/writer';
import { priceText } from './claimDoc';

export interface HistoryInput { item: Item; history: HistoryRow[]; open: Task[]; technicians: Technician[]; today: IsoDate; withCosts: boolean; withTechnicians: boolean }
export const historyTitle = (item: Item): string => `${t('Ιστορικό συσκευής')}: ${displayName(item) || t('Χωρίς όνομα')}`;

export function historySpec({ item, history, open, technicians, today, withCosts, withTechnicians }: HistoryInput, files: PdfAppendix[]): PdfSpec {
  const until = warrantyInfo(item, today).until;
  const rows = ([
    [t('Μάρκα'), item.brand], [t('Μοντέλο'), item.model], [t('Σειριακός αριθμός'), item.serial],
    [t('Ημερομηνία αγοράς'), item.purchase.date && fmtDate(item.purchase.date)], [t('Τιμή'), withCosts ? priceText(item) : undefined], [t('Εγγύηση έως'), until ? fmtDate(until) : undefined],
  ] as [string, string | undefined][]).filter((r): r is [string, string] => !!r[1]?.trim());
  const paid = withCosts && history.some((h) => h.entry.cost !== undefined);
  const planned = open.filter((x) => x.due);
  const blocks: PdfBlock[] = [
    { type: 'title', text: t('Ιστορικό συσκευής'), sub: [displayName(item), fmtDate(today)].filter(Boolean).join(' · ') },
    ...(rows.length ? [{ type: 'heading', text: t('Το προϊόν') } as const, { type: 'rows', rows } as const] : []),
    { type: 'heading', text: t('Συντηρήσεις και επισκευές') },
    { type: 'table',
      columns: [{ title: t('Ημερομηνία'), width: 0.22 }, { title: t('Τι'), width: paid ? 0.58 : 0.78 }, ...(paid ? [{ title: t('Κόστος'), width: 0.2, right: true }] : [])],
      rows: history.map(({ task, entry }) => [fmtDate(entry.date),
        [task.title, [taskKindLabel(task.kind), withTechnicians && technicianNames(task, technicians), entry.note].filter(Boolean).join(' · ')].join('\n'),
        ...(paid ? [costText([entry]) || '—'] : [])]),
      ...(paid ? { total: [t('Σύνολο'), '', costText(history.map((h) => h.entry))] } : {}) },
    ...(planned.length ? [{ type: 'heading', text: t('Προγραμματισμένα') } as const,
      { type: 'rows', rows: planned.map((x): [string, string] => [fmtDate(x.due!), [x.title, x.repeatMonths && repeatText(x.repeatMonths)].filter(Boolean).join(' · ')]) } as const] : []),
    ...(files.length ? [{ type: 'heading', text: t('Συνημμένα') } as const, { type: 'text', text: files.map((f) => f.caption).join('\n') } as const] : []),
  ];
  return { title: historyTitle(item), lang: getLang(), blocks, appendix: files, footer: t('Ιστορικό συσκευής') };
}

/** Οι αποδείξεις κάθε εργασίας, με μοναδική λεζάντα. */
export const historyReceipts = (history: HistoryRow[]): StoredAppendix[] =>
  history.flatMap(({ task, entry }) => task.attachments.filter((a) => entry.files.includes(a.id)).map((attachment) => ({ attachment, name: `${task.title}, ${fmtDate(entry.date)}` })))
    .map(({ attachment, name }, i) => ({ attachment, caption: t('Παραστατικό {n}: {name}', { n: i + 1, name }) }));

export function historyCsv({ history, technicians, withCosts, withTechnicians }: HistoryInput): Blob {
  const head: CsvCell[] = [t('Ημερομηνία'), t('Τι'), t('Είδος'), ...(withCosts ? [t('Κόστος'), t('Νόμισμα')] : []), ...(withTechnicians ? [t('Τεχνικός')] : []), t('Σημείωση')];
  return csvBlob([head, ...history.map(({ task, entry }): CsvCell[] => [entry.date, task.title, taskKindLabel(task.kind),
    ...(withCosts ? [entry.cost, entry.cost === undefined ? undefined : entry.currency ?? DEFAULT_CURRENCY] : []), ...(withTechnicians ? [technicianNames(task, technicians)] : []), entry.note])]);
}
