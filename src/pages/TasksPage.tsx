/** «Εργασίες»: τι πρέπει να γίνει στο σπίτι, τι έγινε και πόσο κόστισε φέτος. */
import { useState } from 'react';
import { useItems } from '@/data/library';
import { useTasks } from '@/data/tasks';
import { today } from '@/domain/dates';
import { dueIn, historyOf, openTasks } from '@/domain/task';
import { t, tn } from '@/i18n';
import { DoneTaskRow, OpenTaskRow } from '@/components/tasks/TaskRows';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { costText, placeText } from '@/components/tasks/taskText';
import { IconPlus, IconTasks } from '@/components/icons';

const PAGE = 20;

export default function TasksPage() {
  const tasks = useTasks(), items = useItems();
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const now = today(), year = now.slice(0, 4);
  const open = openTasks(tasks), history = historyOf(tasks);
  const late = open.filter((x) => (dueIn(x, now) ?? 0) < 0).length;
  const spent = costText(history.filter((h) => h.entry.date.startsWith(year)).map((h) => h.entry));
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(1rem+env(safe-area-inset-top))]">
      <h1 className="pb-4 pt-2 text-[32px] font-extrabold leading-tight">{t('Εργασίες')}</h1>
      <div className="flex flex-col gap-4">
        {tasks.length === 0 && (
          <div className="card p-6 text-center">
            <IconTasks className="mx-auto text-5xl text-accent" />
            <p className="mt-3 text-[17px] font-bold">{t('Ό,τι θέλει φροντίδα, στην ώρα του')}</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{t('Συντηρήσεις με υπενθύμιση, και επισκευές με κόστος και τεχνικό.')}</p>
          </div>
        )}
        {late > 0 && <p className="rounded-2xl bg-warn-soft p-3.5 text-[15px] font-bold text-warn">{tn(late, '{n} εκπρόθεσμη', '{n} εκπρόθεσμες')}</p>}
        {open.length > 0 && (
          <section className="card px-5 py-3" aria-label={t('Εκκρεμούν')}>
            <h2 className="section-title pt-2">{t('Εκκρεμούν')}</h2>
            <ul className="divide-y divide-line">{open.map((x) => <OpenTaskRow key={x.id} task={x} place={placeText(x, items)} />)}</ul>
          </section>
        )}
        <button type="button" className="btn btn-primary w-full" onClick={() => setAdding(true)}><IconPlus className="text-xl" />{t('Νέα εργασία')}</button>
        {history.length > 0 && (
          <section className="card px-5 py-3" aria-label={t('Έγιναν')}>
            <div className="flex items-baseline justify-between gap-3 pt-2">
              <h2 className="section-title">{t('Έγιναν')}</h2>
              {spent && <p className="text-[14px] text-ink-2">{t('Έξοδα {year}: {amount}', { year, amount: spent })}</p>}
            </div>
            <ul className="divide-y divide-line">{history.slice(0, shown).map((r) => <DoneTaskRow key={r.entry.id} row={r} place={placeText(r.task, items)} />)}</ul>
            {history.length > shown && <button type="button" className="btn btn-ghost w-full" onClick={() => setShown(shown + PAGE)}>{t('Περισσότερα')}</button>}
          </section>
        )}
      </div>
      {adding && <TaskSheet onClose={() => setAdding(false)} />}
    </div>
  );
}
