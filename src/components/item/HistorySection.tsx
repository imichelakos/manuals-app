/** Καρτέλα προϊόντος → «Εργασίες»: τι εκκρεμεί, τι έγινε και πόσο έχει κοστίσει συνολικά το προϊόν. */
import { useState } from 'react';
import type { Item } from '@/domain/model';
import { historyOf, openTasks, type TaskKind } from '@/domain/task';
import { currencyOf } from '@/domain/currency';
import { today } from '@/domain/dates';
import { ownershipOf } from '@/domain/stats';
import { useTasks } from '@/data/tasks';
import { fmtDate, t, yearsText } from '@/i18n';
import { DoneTaskRow, OpenTaskRow } from '@/components/tasks/TaskRows';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { costText } from '@/components/tasks/taskText';
import { IconPlus, IconUpload } from '@/components/icons';
import { HistorySheet } from './HistorySheet';

export function HistorySection({ item }: { item: Item }) {
  const [adding, setAdding] = useState<TaskKind | null>(null);
  const [exporting, setExporting] = useState(false);
  const tasks = useTasks().filter((x) => x.itemId === item.id);
  const open = item.gone ? [] : openTasks(tasks), history = historyOf(tasks);
  const { price, currency, date } = item.purchase;
  const own = ownershipOf(item, tasks, currencyOf(item.purchase), today());
  const perYear = item.category === 'collectible' ? null : own.perYear; // ό,τι κρατά ή ανεβάζει την αξία του δεν «κοστίζει ανά έτος»
  const paid = history.some((h) => h.entry.cost !== undefined) || perYear !== null;
  return (
    <section className="card p-5" aria-label={t('Εργασίες')}>
      <h2 className="section-title">{t('Εργασίες')}</h2>
      {tasks.length === 0 && <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Συντηρήσεις και επισκευές αυτού του προϊόντος.')}</p>}
      {tasks.length > 0 && (
        <ul className="mt-1 divide-y divide-line">
          {open.map((x) => <OpenTaskRow key={x.id} task={x} />)}
          {history.map((r) => <DoneTaskRow key={r.entry.id} row={r} />)}
        </ul>
      )}
      {paid && (
        <dl className="border-t border-line pt-3 text-[15px]">
          {price !== undefined && <div className="flex justify-between gap-3 pb-1.5 text-ink-2"><dt>{t('Αγορά')}{date && ` · ${fmtDate(date)}`}</dt><dd className="tabular-nums">{costText([{ cost: price, currency }])}</dd></div>}
          <div className="flex justify-between gap-3 font-bold"><dt>{t('Έξοδα συνολικά')}</dt><dd className="tabular-nums">{costText([...(price !== undefined ? [{ cost: price, currency }] : []), ...history.map((h) => h.entry)])}</dd></div>
          {own.sold > 0 && <div className="flex justify-between gap-3 pt-1.5 text-ink-2"><dt>{t('Από την πώληση')}</dt><dd className="tabular-nums">−{costText([{ cost: own.sold, currency: own.currency }])}</dd></div>}
          {perYear !== null && !own.otherCurrency && <div className="flex justify-between gap-3 pt-1.5 text-ink-2"><dt>{t('Ανά έτος κατοχής')} · {yearsText(own.years!)}</dt><dd className="tabular-nums">{costText([{ cost: perYear, currency: own.currency }])}</dd></div>}
        </dl>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-plain" onClick={() => setAdding('maintenance')}><IconPlus className="text-xl" />{t('Συντήρηση')}</button>
        <button type="button" className="btn btn-plain" onClick={() => setAdding('repair')}><IconPlus className="text-xl" />{t('Επισκευή')}</button>
      </div>
      {history.length > 0 && <button type="button" className="btn btn-soft mt-2.5 w-full" onClick={() => setExporting(true)}><IconUpload className="text-xl" />{t('Εξαγωγή ιστορικού')}</button>}
      {exporting && <HistorySheet item={item} history={history} open={open} onClose={() => setExporting(false)} />}
      {adding && <TaskSheet preset={{ itemId: item.id, kind: adding }} onClose={() => setAdding(null)} />}
    </section>
  );
}
