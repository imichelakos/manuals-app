/** «Εργασίες»: τι πρέπει να γίνει στο σπίτι, τι έγινε και πόσο κόστισε φέτος. Αναζήτηση, φίλτρα και ταξινόμηση (domain/taskSearch). */
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { useAllItems, useItems } from '@/data/library';
import { useTasks } from '@/data/tasks';
import { useTechnicians } from '@/data/technicians';
import { setTaskView, useTaskView } from '@/data/viewState';
import { roomNames } from '@/domain/rooms';
import { today } from '@/domain/dates';
import { displayName } from '@/domain/model';
import { dueIn, openTasks, remindable, taskKinds, type Task } from '@/domain/task';
import { isFiltering, NO_TASK_FILTERS, searchTasks, type TaskFilters, type TaskSort } from '@/domain/taskSearch';
import { compareText, t, tn } from '@/i18n';
import { DoneTaskRow, OpenTaskRow } from '@/components/tasks/TaskRows';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { costText, placeText } from '@/components/tasks/taskText';
import { SearchField } from '@/components/SearchField';
import { SortSelect } from '@/components/SortSelect';
import { IconPlus, IconTasks } from '@/components/icons';

const PAGE = 20;
const ROOM = 'room:', ITEM = 'item:';

export default function TasksPage() {
  const tasks = useTasks(), items = useAllItems(), mine = useItems();
  const { query, filters: f, sort } = useTaskView();
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const now = today(), year = now.slice(0, 4);
  const q = useDeferredValue(query);
  const { open, history } = searchTasks(tasks, items, { query: q, filters: f, sort, today: now, compare: compareText, place: (x) => placeText(x, items), technicians: useTechnicians() });
  const late = openTasks(remindable(tasks, mine)).filter((x) => (dueIn(x, now) ?? 0) < 0).length;
  const spent = costText(history.filter((h) => h.entry.date.startsWith(year)).map((h) => h.entry));
  const narrowed = q.trim() !== '' || isFiltering(f);
  const set = (p: Partial<TaskFilters>) => { setTaskView({ filters: { ...f, ...p } }); setShown(PAGE); };
  const sorts: [TaskSort, string][] = [['date', t('Ημερομηνία')], ['name', t('Όνομα')], ['place', t('Προϊόν ή χώρος')], ['cost', t('Κόστος')]];

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(1rem+env(safe-area-inset-top))]">
      <div className="flex items-end justify-between gap-3 pb-4 pt-2">
        <h1 className="text-[32px] font-extrabold leading-tight">{t('Εργασίες')}</h1>
        <Link to="/technicians" className="mb-1 flex min-h-11 items-center text-[15px] font-semibold text-accent">{t('Τεχνικοί')}<span aria-hidden="true" className="pl-1">›</span></Link>
      </div>
      <div className="flex flex-col gap-4">
        {tasks.length === 0 ? (
          <div className="card p-6 text-center">
            <IconTasks className="mx-auto text-5xl text-accent" />
            <p className="mt-3 text-[17px] font-bold">{t('Ό,τι θέλει φροντίδα, στην ώρα του')}</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{t('Συντηρήσεις με υπενθύμιση, και επισκευές με κόστος και τεχνικό.')}</p>
          </div>
        ) : (
          <div>
            <SearchField value={query} placeholder={t('Εργασία, προϊόν, τεχνικός…')} onChange={(v) => { setTaskView({ query: v }); setShown(PAGE); }} />
            <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1">
              {(late > 0 || f.late) && <button type="button" aria-pressed={f.late} className={`chip ${f.late ? 'chip-on' : 'text-warn'}`} onClick={() => set({ late: !f.late })}>{tn(late, '{n} εκπρόθεσμη', '{n} εκπρόθεσμες')}</button>}
              {taskKinds.map((k) => <button key={k} type="button" aria-pressed={f.kind === k} className={`chip ${f.kind === k ? 'chip-on' : ''}`} onClick={() => set({ kind: f.kind === k ? 'any' : k })}>{k === 'repair' ? t('Επισκευές') : t('Συντηρήσεις')}</button>)}
              <PlaceFilter tasks={tasks} filters={f} onChange={set} />
            </div>
            <div className="mt-1 flex items-center justify-between gap-3 text-sm text-ink-2" aria-live="polite">
              <span>{narrowed ? tn(open.length + history.length, '{n} αποτέλεσμα', '{n} αποτελέσματα') : t('Όλες οι εργασίες')}</span>
              <span className="flex items-center gap-4">
                {narrowed && <button type="button" className="font-semibold text-accent" onClick={() => setTaskView({ query: '', filters: NO_TASK_FILTERS })}>{t('Καθαρισμός')}</button>}
                <SortSelect value={sort} options={sorts} onChange={(v) => setTaskView({ sort: v })} />
              </span>
            </div>
          </div>
        )}
        {narrowed && !open.length && !history.length && (
          <div className="card p-6 text-center">
            <p className="font-bold">{t('Δεν βρέθηκε κάτι')}</p>
            <p className="mt-1 text-sm text-ink-2">{t('Δοκίμασε λιγότερες λέξεις ή αφαίρεσε κάποιο φίλτρο.')}</p>
          </div>
        )}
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

/** Προϊόν ή χώρος: μόνο όσα έχουν εργασίες. */
function PlaceFilter({ tasks, filters: f, onChange }: { tasks: Task[]; filters: TaskFilters; onChange: (p: Partial<TaskFilters>) => void }) {
  const items = useAllItems();
  const used = new Set(tasks.map((x) => x.itemId));
  const withTasks = items.filter((i) => used.has(i.id));
  const rooms = roomNames(tasks.filter((x) => !x.itemId).map((x) => x.room), withTasks.map((i) => i.room)).sort(compareText);
  const names = withTasks.map((i) => ({ id: i.id, name: displayName(i) || t('Χωρίς όνομα') })).sort((a, b) => compareText(a.name, b.name));
  if (!rooms.length && !names.length) return null;
  const value = f.itemId ? ITEM + f.itemId : f.room ? ROOM + f.room : '';
  return (
    <select aria-label={t('Προϊόν ή χώρος')} className={`chip max-w-56 appearance-none ${value ? 'chip-on' : ''}`} value={value}
      onChange={(e) => { const v = e.target.value; onChange({ itemId: v.startsWith(ITEM) ? v.slice(ITEM.length) : '', room: v.startsWith(ROOM) ? v.slice(ROOM.length) : '' }); }}>
      <option value="">{t('Προϊόν ή χώρος')}</option>
      {rooms.length > 0 && <optgroup label={t('Χώροι')}>{rooms.map((r) => <option key={r} value={ROOM + r}>{r}</option>)}</optgroup>}
      {names.length > 0 && <optgroup label={t('Προϊόντα')}>{names.map((i) => <option key={i.id} value={ITEM + i.id}>{i.name}</option>)}</optgroup>}
    </select>
  );
}
