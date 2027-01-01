import { fmtMoney, fmtPercent } from '@/i18n';

/** «+2.200 € (+69%)» */
export const growthText = (amount: number, ratio: number, currency: string): string => {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : '';
  return `${sign}${fmtMoney(Math.abs(amount), currency)} (${sign}${fmtPercent(Math.abs(ratio))})`;
};
