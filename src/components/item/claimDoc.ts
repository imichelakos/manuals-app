/** Το περιεχόμενο του PDF «Κάτι χάλασε;» στη γλώσσα της εφαρμογής: στοιχεία της καρτέλας + ό,τι έγραψε ο χρήστης. */
import { boughtProtections, partUntil } from '@/domain/warranty';
import type { HistoryRow } from '@/domain/task';
import { costText, taskKindLabel } from '@/components/tasks/taskText';
import { technicianNames, type Technician } from '@/domain/technician';
import type { Claim, ClaimKind } from '@/domain/claim';
import { currencyOf } from '@/domain/currency';
import type { IsoDate } from '@/domain/dates';
import { displayName, type Item } from '@/domain/model';
import { fmtDate, fmtMoney, getLang, t } from '@/i18n';
import type { PdfAppendix, PdfBlock, PdfSpec } from '@/services/pdf/writer';

export const claimTitle = (kind: ClaimKind): string =>
  kind === 'warranty' ? t('Αίτημα εγγύησης') : kind === 'return' ? t('Αίτημα επιστροφής') : t('Στοιχεία για την ασφάλεια');

export const priceText = (item: Item): string | undefined => (item.purchase.price === undefined ? undefined : fmtMoney(item.purchase.price, currencyOf(item.purchase)));

export function claimSpec({ item, kind, claim, problem, today, files, history, technicians }: {
  item: Item; kind: ClaimKind; claim: Claim; problem: string; today: IsoDate; files: PdfAppendix[]; history: HistoryRow[]; technicians: Technician[];
}): PdfSpec {
  const title = claimTitle(kind);
  const { purchase } = item;
  // μόνο συμπληρωμένα στοιχεία: κενές γραμμές σε έγγραφο προς τρίτους δεν βοηθούν
  const rows = (list: [string, string | undefined][]) => list.filter((r): r is [string, string] => !!r[1]?.trim());
  const product = rows([
    [t('Προϊόν'), item.name], [t('Μάρκα'), item.brand], [t('Μοντέλο'), item.model], [t('Σειριακός αριθμός'), item.serial],
  ]);
  const bought = rows([
    [t('Ημερομηνία αγοράς'), purchase.date && fmtDate(purchase.date)], [t('Κατάστημα'), purchase.store], [t('Τιμή'), priceText(item)],
    [t('Εγγύηση έως'), kind !== 'insurance' && claim.warranty.until ? fmtDate(claim.warranty.until) : undefined],
    [t('Προστασία που αγόρασες'), kind === 'insurance' ? undefined : boughtProtections(item, today).map((p) => { const until = partUntil(item, p); return [p.name, until && t('έως {d}', { d: fmtDate(until) })].filter(Boolean).join(', '); }).join('\n')],
    [t('Σημείωση εγγύησης'), kind === 'warranty' ? item.warranty.note : undefined],
  ]);
  const blocks: PdfBlock[] = [
    { type: 'title', text: title, sub: [displayName(item), fmtDate(today)].filter(Boolean).join(' · ') },
    ...(problem.trim() ? [{ type: 'heading', text: t('Τι συνέβη') } as const, { type: 'text', text: problem.trim() } as const] : []),
    ...(product.length ? [{ type: 'heading', text: t('Το προϊόν') } as const, { type: 'rows', rows: product } as const] : []),
    ...(bought.length ? [{ type: 'heading', text: t('Η αγορά') } as const, { type: 'rows', rows: bought } as const] : []),
    ...(history.length ? [{ type: 'heading', text: t('Ιστορικό εργασιών') } as const,
      { type: 'table', columns: [{ title: t('Ημερομηνία'), width: 0.22 }, { title: t('Τι'), width: 0.58 }, { title: t('Κόστος'), width: 0.2, right: true }],
        rows: history.map(({ task, entry }) => [fmtDate(entry.date), [task.title, [taskKindLabel(task.kind), technicianNames(task, technicians), entry.note].filter(Boolean).join(' · ')].join('\n'), costText([entry]) || '—']) } as const] : []),
    ...(files.length ? [{ type: 'heading', text: t('Συνημμένα') } as const, { type: 'text', text: files.map((f, i) => `${i + 1}. ${f.caption}`).join('\n') } as const] : []),
  ];
  return { title: `${title}: ${displayName(item)}`, lang: getLang(), blocks, appendix: files, footer: title };
}
