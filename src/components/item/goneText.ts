import { type GoneKind } from '@/domain/gone';
import { currencyOf, DEFAULT_CURRENCY } from '@/domain/currency';
import type { Item } from '@/domain/model';
import { fmtDate, fmtMoney, t } from '@/i18n';

export const goneLabel = (how: GoneKind): string => ({
  sold: t('Πουλήθηκε'), given: t('Χαρίστηκε'), recycled: t('Ανακυκλώθηκε ή αποσύρθηκε'), broken: t('Καταστράφηκε'), lost: t('Κλάπηκε ή χάθηκε'),
})[how];
/** «Πουλήθηκε · 30 Δεκ 2026 · 180 €» */
export function goneText({ gone: g, purchase }: Item): string {
  if (!g) return '';
  return [goneLabel(g.how), fmtDate(g.date), g.amount !== undefined && fmtMoney(g.amount, g.currency ?? (purchase.price !== undefined ? currencyOf(purchase) : DEFAULT_CURRENCY))].filter(Boolean).join(' · ');
}
