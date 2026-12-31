/**
 * Κοινό πλαίσιο διαγραμμάτων με τον χρόνο οριζόντια: λεζάντα με ό,τι είναι επιλεγμένο, το όριο του άξονα, και οι άκρες του χρόνου.
 * Το σχέδιο είναι κρυφό στον αναγνώστη οθόνης: όποια οθόνη δείχνει διάγραμμα δίνει τα ίδια στοιχεία και ως κείμενο.
 */
import type { PointerEvent, ReactNode } from 'react';

export const CHART = { w: 340, h: 132, top: 10, bottom: 122, side: 8 } as const;

export function ChartFrame({ label, title, value, limit, ends, height = CHART.h, onPoint, children }: {
  label: string; title: ReactNode; value?: ReactNode; /** το ποσό της πάνω γραμμής */ limit?: string; ends: [string, string]; height?: number;
  /** θέση του δαχτύλου στις μονάδες του σχεδίου */ onPoint: (x: number) => void; children: ReactNode;
}) {
  const point = (e: PointerEvent<SVGSVGElement>) => { const box = e.currentTarget.getBoundingClientRect(); onPoint(((e.clientX - box.left) / box.width) * CHART.w); };
  return (
    <figure className="mt-3" aria-label={label}>
      <figcaption className="flex min-h-5 items-baseline justify-between gap-3 text-[13px] text-ink-2">
        <span className="min-w-0 break-words">{title}</span>{value !== undefined && <span className="shrink-0 font-bold tabular-nums text-ink">{value}</span>}
      </figcaption>
      <div className="relative">
        {limit && <span className="pointer-events-none absolute left-0 top-3.5 text-[11px] tabular-nums text-ink-3" aria-hidden="true">{limit}</span>}
        <svg viewBox={`0 ${CHART.h - height} ${CHART.w} ${height}`} className="mt-1.5 block w-full touch-pan-y select-none" aria-hidden="true" onPointerDown={point} onPointerMove={point}>{children}</svg>
      </div>
      <div className="mt-1 flex justify-between gap-3 text-[12px] tabular-nums text-ink-3" aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></div>
    </figure>
  );
}

export const GridLines = ({ at }: { at: number[] }) => (
  <>{at.map((k) => <line key={k} x1={0} x2={CHART.w} y1={CHART.bottom - k * (CHART.bottom - CHART.top)} y2={CHART.bottom - k * (CHART.bottom - CHART.top)} className="stroke-line" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}</>
);
