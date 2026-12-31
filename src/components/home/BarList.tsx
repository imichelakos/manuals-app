/** Οριζόντιες μπάρες μεγέθους, ένα χρώμα: το ποσό γράφεται πάντα δίπλα, άρα η μπάρα είναι διακοσμητική για τον αναγνώστη οθόνης. */
import type { ReactNode } from 'react';
import { Link } from 'react-router';

export interface BarRow { key: string; name: string; amount: number; value: string; sub?: ReactNode; to?: string }

/** plain: χωρίς μπάρες, όταν από πάνω υπάρχει διάγραμμα με τα ίδια ποσά */
export function BarList({ rows, plain }: { rows: BarRow[]; plain?: boolean }) {
  const max = Math.max(...rows.map((r) => r.amount), 1);
  return (
    <ul className="mt-2 space-y-3.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            {r.to ? <Link to={r.to} className="min-w-0 break-words font-semibold">{r.name}</Link> : <span className="min-w-0 break-words font-semibold">{r.name}</span>}
            <span className="shrink-0 tabular-nums">{r.value}</span>
          </div>
          {!plain && <div className="mt-1.5 h-2" aria-hidden="true"><div className="h-full min-w-1 rounded-r-[4px] bg-accent" style={{ width: `${(r.amount / max) * 100}%` }} /></div>}
          {r.sub && <p className="mt-1 text-[13px] leading-snug text-ink-2">{r.sub}</p>}
        </li>
      ))}
    </ul>
  );
}
