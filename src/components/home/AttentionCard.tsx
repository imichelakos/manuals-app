/** Πάνω στο «Σπίτι»: ό,τι θέλει προσοχή, έως 3 γραμμές· τα υπόλοιπα με ένα πάτημα. Κρύβεται όταν δεν υπάρχει τίποτα. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useDamages } from '@/data/damages';
import { useItems } from '@/data/library';
import { usePolicies } from '@/data/policies';
import { reminderPath } from '@/data/reminderRuntime';
import { useTasks } from '@/data/tasks';
import { needsAttention, type Attention } from '@/domain/attention';
import { today } from '@/domain/dates';
import { remindable } from '@/domain/task';
import { t, tn } from '@/i18n';
import { expiryText } from '@/components/expiryText';
import { IconShield, IconTasks, IconWarn } from '@/components/icons';
import { noticeDays, noticeText } from '@/components/insurance/noticeText';

const SHOWN = 3;
interface Row { key: string; to: string; title: string; text: string; late: boolean; task?: boolean; notice?: boolean }

const taskText = (left: number): string =>
  left < 0 ? tn(-left, 'Έπρεπε να γίνει πριν {n} ημέρα', 'Έπρεπε να γίνει πριν {n} ημέρες') : left === 0 ? t('Να γίνει σήμερα') : tn(left, 'Να γίνει σε {n} ημέρα', 'Να γίνει σε {n} ημέρες');

const rowOf = (a: Attention): Row => ({
  key: a.key, to: reminderPath(a), title: a.name || (a.about === 'policy' ? t('Ασφαλιστήριο') : t('Χωρίς όνομα')),
  text: a.about === 'task' ? taskText(a.daysLeft) : expiryText(a.about, a.daysLeft), late: a.daysLeft < 0, task: a.about === 'task',
});

export function AttentionCard() {
  const items = useItems(), policies = usePolicies(), tasks = useTasks(), damages = useDamages(), now = today();
  const [all, setAll] = useState(false);
  const due = useMemo(() => needsAttention([...items, ...policies, ...remindable(tasks, items)], now), [items, policies, tasks, now]);
  // ζημιά που περιμένει ειδοποίηση της ασφαλιστικής: έχει προθεσμία, άρα πρώτη
  const notices: Row[] = damages.flatMap((d) => { const text = noticeText(d); return text ? [{ key: d.id, to: `/insurance/damage/${d.id}`, title: t('Δήλωση ζημιάς'), text, late: noticeDays(d)! < 0, notice: true }] : []; });
  const rows = [...notices, ...due.map(rowOf)];
  if (!rows.length) return null;
  const rest = rows.length - SHOWN;
  return (
    <section className="card mb-3" aria-labelledby="attention">
      <h2 id="attention" className="section-title px-4 pt-4">{t('Θέλουν προσοχή')}</h2>
      <ul className="mt-1 divide-y divide-line">
        {(all ? rows : rows.slice(0, SHOWN)).map((r) => {
          const Icon = r.task ? IconTasks : r.late || r.notice ? IconWarn : IconShield;
          return (
            <li key={r.key}>
              <Link to={r.to} className="flex items-center gap-3 px-4 py-3">
                <Icon className={`shrink-0 text-2xl ${r.late ? 'text-bad' : 'text-warn'}`} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{r.title}</span><span className={`block text-[13px] leading-snug ${r.late ? 'text-bad' : 'text-ink-2'}`}>{r.text}</span></span>
                <span className="text-ink-3" aria-hidden="true">›</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {rest > 0 && <button type="button" aria-expanded={all} className="btn btn-ghost w-full text-sm" onClick={() => setAll((v) => !v)}>{all ? t('Λιγότερα') : t('+{n} ακόμη', { n: rest })}</button>}
    </section>
  );
}
