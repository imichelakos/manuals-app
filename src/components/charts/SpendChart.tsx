/** Έξοδα ανά έτος σε στήλες, χωρισμένες σε αγορές, επισκευές και συντηρήσεις. Πάτημα σε στήλη δείχνει το έτος της. */
import { useState } from 'react';
import { niceMax } from '@/domain/chartScale';
import type { YearSpend } from '@/domain/stats';
import { fmtMoney, t } from '@/i18n';
import { CHART, ChartFrame, GridLines } from './ChartFrame';

const { w: W, top: TOP, bottom: BOTTOM } = CHART;
/** το χρώμα ακολουθεί το είδος του εξόδου, σε όλη την εφαρμογή */
const PARTS = [['purchases', 'fill-chart-1', 'bg-chart-1'], ['repairs', 'fill-chart-2', 'bg-chart-2'], ['maintenance', 'fill-chart-3', 'bg-chart-3']] as const;
const GAP = 1.5;

/** `years`: συνεχόμενα, παλιότερο πρώτα (domain/stats yearSeries), τουλάχιστον δύο. */
export function SpendChart({ years, currency }: { years: YearSpend[]; currency: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = niceMax(Math.max(...years.map((y) => y.total))), slot = W / years.length, width = Math.min(24, slot * 0.62);
  const shown = years.find((y) => y.year === picked) ?? years.at(-1)!;
  const names = { purchases: t('Αγορές'), repairs: t('Επισκευές'), maintenance: t('Συντηρήσεις') };
  return (
    <>
      <ChartFrame label={t('Έξοδα ανά έτος')} title={shown.year} value={fmtMoney(shown.total, currency)} limit={fmtMoney(max, currency)} ends={[String(years[0]!.year), String(years.at(-1)!.year)]}
        onPoint={(x) => setPicked(years[Math.min(years.length - 1, Math.max(0, Math.floor(x / slot)))]!.year)}>
        <GridLines at={[0, 0.5, 1]} />
        {years.map((y, i) => {
          const x = i * slot + (slot - width) / 2, parts = PARTS.filter(([k]) => y[k] > 0);
          const sizes = parts.map(([k]) => (y[k] / max) * (BOTTOM - TOP));
          return (
            <g key={y.year} opacity={y.year === shown.year ? 1 : 0.55}>
              {parts.map(([k, fill], n) => {
                const base = BOTTOM - sizes.slice(0, n).reduce((a, b) => a + b, 0), top = base - sizes[n]!, end = n === parts.length - 1;
                const h = Math.max(1, sizes[n]! - (n ? GAP : 0)), r = end ? Math.min(4, h, width / 2) : 0; // στρογγυλή μόνο η κορυφή
                return <path key={k} className={fill} d={`M${x} ${top + h}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + width - r}Q${x + width} ${top} ${x + width} ${top + r}V${top + h}Z`} />;
              })}
            </g>
          );
        })}
      </ChartFrame>
      <ul className="mb-4 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
        {PARTS.filter(([k]) => years.some((y) => y[k] > 0)).map(([k, , bg]) => <li key={k} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-[3px] ${bg}`} aria-hidden="true" />{names[k]}</li>)}
      </ul>
    </>
  );
}
