/** Το περιεχόμενο του PDF «Κάτι χάλασε;» στη γλώσσα της εφαρμογής: στοιχεία της καρτέλας + ό,τι έγραψε ο χρήστης. */
import type { Claim, ClaimKind } from '@/domain/claim';
import { currencyOf } from '@/domain/currency';
import type { IsoDate } from '@/domain/dates';
import { displayName, type Item } from '@/domain/model';
import { fmtDate, getLang, locale, t } from '@/i18n';
import type { PdfAppendix, PdfBlock, PdfSpec } from '@/services/pdf/writer';

export const claimTitle = (kind: ClaimKind): string =>
  kind === 'warranty' ? t('Αίτημα εγγύησης') : kind === 'return' ? t('Αίτημα επιστροφής') : t('Στοιχεία για την ασφάλεια');

export const priceText = (item: Item): string | undefined => (item.purchase.price === undefined ? undefined
  : new Intl.NumberFormat(locale(), { style: 'currency', currency: currencyOf(item.purchase) }).format(item.purchase.price));

export function claimSpec({ item, kind, claim, problem, today, files }: {
  item: Item; kind: ClaimKind; claim: Claim; problem: string; today: IsoDate; files: PdfAppendix[];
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
    [t('Σημείωση εγγύησης'), kind === 'warranty' ? item.warranty.note : undefined],
  ]);
  const blocks: PdfBlock[] = [
    { type: 'title', text: title, sub: [displayName(item), fmtDate(today)].filter(Boolean).join(' · ') },
    ...(problem.trim() ? [{ type: 'heading', text: t('Τι συνέβη') } as const, { type: 'text', text: problem.trim() } as const] : []),
    ...(product.length ? [{ type: 'heading', text: t('Το προϊόν') } as const, { type: 'rows', rows: product } as const] : []),
    ...(bought.length ? [{ type: 'heading', text: t('Η αγορά') } as const, { type: 'rows', rows: bought } as const] : []),
    ...(files.length ? [{ type: 'heading', text: t('Συνημμένα') } as const, { type: 'text', text: files.map((f, i) => `${i + 1}. ${f.caption}`).join('\n') } as const] : []),
  ];
  return { title: `${title}: ${displayName(item)}`, lang: getLang(), blocks, appendix: files, footer: title };
}
