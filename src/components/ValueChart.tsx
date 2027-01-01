/**
 * Ένα ποσό μέσα στον χρόνο: γραμμή με σημεία, σε πραγματική κλίμακα ημερομηνιών και με άξονα από το 0, ώστε η κλίση να μην
 * υπερβάλλει. Πάτημα ή σύρσιμο διαλέγει το κοντινότερο σημείο. Οι τιμές υπάρχουν και ως κείμενο δίπλα του, στην οθόνη που το δείχνει.
 */
import { useState, type PointerEvent } from 'react';
import { niceMax } from '@/domain/chartScale';
import { daysBetween, type IsoDate } from '@/domain/dates';
import { fmtDate, fmtMoney } from '@/i18n';

export interface ChartPoint { key: string; date: IsoDate; amount: number; label: string }

const W = 340, H = 132, TOP = 10, BOTTOM = 122, SIDE = 8;

/** `points`: παλιότερο πρώτα, τουλάχιστον δύο. */
export function ValueChart({ points, currency, label }: { points: ChartPoint[]; currency: string; label: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const first = points[0]!, last = points.at(-1)!, max = niceMax(Math.max(...points.map((p) => p.amount)));
  const span = daysBetween(first.date, last.date) || 1;
  const at = points.map((p) => ({ ...p, x: SIDE + ((daysBetween(first.date, p.date) ?? 0) / span) * (W - 2 * SIDE), y: BOTTOM - (p.amount / max) * (BOTTOM - TOP) }));
  const line = at.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  const shown = at.find((p) => p.key === picked) ?? at.at(-1)!;
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - box.left) / box.width) * W;
    setPicked(at.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).key);
  };
  return (
    <figure className="mt-3" aria-label={label}>
      <figcaption className="flex items-baseline justify-between gap-3 text-[13px] text-ink-2">
        <span className="min-w-0 break-words">{shown.label} · {fmtDate(shown.date)}</span><span className="shrink-0 font-bold tabular-nums text-ink">{fmtMoney(shown.amount, currency)}</span>
      </figcaption>
      <div className="relative">
        <span className="pointer-events-none absolute left-0 top-3.5 text-[11px] tabular-nums text-ink-3" aria-hidden="true">{fmtMoney(max, currency)}</span>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1.5 block w-full touch-pan-y select-none" aria-hidden="true" onPointerDown={pick} onPointerMove={pick}>
        {[0, 0.5, 1].map((k) => <line key={k} x1={0} x2={W} y1={BOTTOM - k * (BOTTOM - TOP)} y2={BOTTOM - k * (BOTTOM - TOP)} className="stroke-line" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
        <path d={`${line}L${at.at(-1)!.x} ${BOTTOM}L${at[0]!.x} ${BOTTOM}Z`} className="fill-accent" opacity={0.1} />
        <line x1={shown.x} x2={shown.x} y1={TOP} y2={BOTTOM} className="stroke-ink-3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={line} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {at.map((p) => <circle key={p.key} cx={p.x} cy={p.y} r={p.key === shown.key ? 6 : 4.5} className="fill-accent stroke-surface" strokeWidth={2} />)}
      </svg>
      </div>
      <div className="mt-1 flex justify-between gap-3 text-[12px] tabular-nums text-ink-3" aria-hidden="true">
        <span>{first.date.slice(0, 4)}</span><span>{last.date.slice(0, 4)}</span>
      </div>
    </figure>
  );
}
