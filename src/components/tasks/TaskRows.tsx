/** Γραμμές εργασιών, ίδιες στην καρτέλα «Εργασίες» και μέσα στο προϊόν: εκκρεμείς, και όσα έγιναν. */
import { Link } from 'react-router';
import type { HistoryRow, Task } from '@/domain/task';
import { fmtDate } from '@/i18n';
import { dueText, costText, repeatText, taskKindLabel } from './taskText';

export function OpenTaskRow({ task, place }: { task: Task; place?: string }) {
  const { text, late } = dueText(task);
  const sub = [place, task.repeatMonths ? repeatText(task.repeatMonths) : taskKindLabel(task.kind)].filter(Boolean).join(' · ');
  return <Row to={`/tasks/${task.id}`} title={task.title} sub={sub} end={text} endClass={late ? 'text-warn' : ''} />;
}
export function DoneTaskRow({ row: { task, entry }, place }: { row: HistoryRow; place?: string }) {
  return <Row to={`/tasks/${task.id}`} title={task.title} sub={[fmtDate(entry.date), place, taskKindLabel(task.kind)].filter(Boolean).join(' · ')} end={costText([entry]) || '✓'} endClass={entry.cost === undefined ? 'text-ok' : ''} />;
}
function Row({ to, title, sub, end, endClass }: { to: string; title: string; sub: string; end: string; endClass: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center justify-between gap-3 py-3">
        <span className="min-w-0"><span className="block break-words text-[15px] font-semibold">{title}</span><span className="block break-words text-[13px] leading-snug text-ink-2">{sub}</span></span>
        <span className={`shrink-0 text-[15px] font-bold tabular-nums ${endClass}`}>{end}</span>
      </Link>
    </li>
  );
}
