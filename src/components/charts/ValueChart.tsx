/** Ένα ποσό μέσα στον χρόνο: γραμμή με σημεία, σε πραγματική κλίμακα ημερομηνιών και με άξονα από το 0, ώστε η κλίση να μην υπερβάλλει. */
import { useState } from 'react';
import { niceMax } from '@/domain/chartScale';
import { daysBetween, type IsoDate } from '@/domain/dates';
import { fmtDate, fmtMoney } from '@/i18n';
import { CHART, ChartFrame, GridLines } from './ChartFrame';

export interface ChartPoint { key: string; date: IsoDate; amount: number; label: string }
const { w: W, top: TOP, bottom: BOTTOM, side: SIDE } = CHART;

/** `points`: παλιότερο πρώτα, τουλάχιστον δύο. */
export function ValueChart({ points, currency, label }: { points: ChartPoint[]; currency: string; label: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const first = points[0]!, last = points.at(-1)!, max = niceMax(Math.max(...points.map((p) => p.amount)));
  const span = daysBetween(first.date, last.date) || 1;
  const at = points.map((p) => ({ ...p, x: SIDE + ((daysBetween(first.date, p.date) ?? 0) / span) * (W - 2 * SIDE), y: BOTTOM - (p.amount / max) * (BOTTOM - TOP) }));
  const line = at.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  const shown = at.find((p) => p.key === picked) ?? at.at(-1)!;
  return (
    <ChartFrame label={label} title={`${shown.label} · ${fmtDate(shown.date)}`} value={fmtMoney(shown.amount, currency)} limit={fmtMoney(max, currency)} ends={[first.date.slice(0, 4), last.date.slice(0, 4)]}
      onPoint={(x) => setPicked(at.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).key)}>
      <GridLines at={[0, 0.5, 1]} />
      <path d={`${line}L${at.at(-1)!.x} ${BOTTOM}L${at[0]!.x} ${BOTTOM}Z`} className="fill-accent" opacity={0.1} />
      <line x1={shown.x} x2={shown.x} y1={TOP} y2={BOTTOM} className="stroke-ink-3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <path d={line} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {at.map((p) => <circle key={p.key} cx={p.x} cy={p.y} r={p.key === shown.key ? 6 : 4.5} className="fill-accent stroke-surface" strokeWidth={2} />)}
    </ChartFrame>
  );
}
