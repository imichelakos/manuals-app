/** Νέα εργασία ή αλλαγή στοιχείων. Νέα που έχει ήδη γίνει (π.χ. περσινή επισκευή) γράφεται κατευθείαν στο ιστορικό. */
import { useId, useState } from 'react';
import { useAllItems } from '@/data/library';
import { saveTask, updateTask } from '@/data/tasks';
import { useRooms } from '@/data/rooms';
import { linkTechnicians, useTechnicians } from '@/data/technicians';
import { currentTechnicians, technicianFields, type TaskTechnician } from '@/domain/technician';
import { addMonths, today } from '@/domain/dates';
import { displayName } from '@/domain/model';
import { emptyTask, MAX_REPEAT_MONTHS, withDone, type Task, type TaskKind } from '@/domain/task';
import { compareText, t } from '@/i18n';
import { OtherNumber, Segmented, Switch } from '@/components/controls';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { TechnicianFields } from './TechnicianFields';
import { commitDone, DoneFields, doneDraft } from './DoneFields';
import { repeatText, taskKindLabel } from './taskText';

const REPEATS = [1, 3, 6, 12] as const;
const ROOM = 'room:';

export function TaskSheet({ task, preset, onClose }: { task?: Task; preset?: Partial<Pick<Task, 'itemId' | 'kind' | 'title' | 'repeatMonths'>>; onClose: () => void }) {
  const id = useId();
  const all = useAllItems(), catalogue = useTechnicians();
  const [f, setF] = useState<Task>(() => task ?? { ...emptyTask(), ...preset });
  const items = all.filter((i) => !i.gone || i.id === f.itemId);
  const [past, setPast] = useState(false);
  const [done, setDone] = useState(() => doneDraft());
  const [technicians, setTechnicians] = useState(() => currentTechnicians(f, catalogue).map(({ id, name, phone }): TaskTechnician => ({ id, name, phone })));
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Task>) => setF((c) => ({ ...c, ...p }));
  const known = useRooms(), room = known.label(f.room);
  const rooms = room && !known.names.includes(room) ? [room, ...known.names] : known.names;
  const names = items.map((i) => ({ id: i.id, name: displayName(i) || t('Χωρίς όνομα') })).sort((a, b) => compareText(a.name, b.name));
  const orphan = f.itemId && !items.some((i) => i.id === f.itemId);

  const save = async () => {
    setBusy(true);
    try {
      const { kind, itemId, repeatMonths, notes } = f;
      const last = f.done.map((d) => d.date).sort().at(-1) ?? today();
      const fields = {
        kind, itemId, repeatMonths, notes: notes.trim().slice(0, 5000), title: f.title.trim(), room: itemId ? '' : f.room.trim(), ...technicianFields(await linkTechnicians(technicians)),
        due: f.due ?? (repeatMonths ? addMonths(last, repeatMonths) ?? undefined : undefined), // επανάληψη χωρίς ημερομηνία: μετρά από σήμερα
      };
      if (task) { await updateTask(task.id, (c) => ({ ...c, ...fields })); }
      else {
        let next: Task = { ...f, ...fields };
        if (past) { const { entry, added } = await commitDone(done); next = withDone({ ...next, attachments: added }, entry); }
        await saveTask(next);
      }
      onClose();
    } catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };

  return (
    <Sheet title={task ? t('Στοιχεία εργασίας') : t('Νέα εργασία')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || !f.title.trim()} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      <div className="space-y-3.5">
        <Segmented<TaskKind> label={t('Είδος')} value={f.kind} onChange={(kind) => set({ kind })} options={[['maintenance', taskKindLabel('maintenance')], ['repair', taskKindLabel('repair')]]} />
        <div>
          <label className="label" htmlFor={`${id}-title`}>{t('Τι')}</label>
          <input id={`${id}-title`} className="input" maxLength={300} value={f.title} placeholder={f.kind === 'repair' ? t('π.χ. αλλαγή αντλίας') : t('π.χ. καθάρισμα φίλτρου')} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-place`}>{t('Προϊόν ή χώρος')}</label>
          <select id={`${id}-place`} className="input" value={f.itemId ?? (room ? ROOM + room : '')}
            onChange={(e) => { const v = e.target.value; set(v.startsWith(ROOM) ? { itemId: undefined, room: v.slice(ROOM.length) } : { itemId: v || undefined, room: '' }); }}>
            <option value="">{t('Γενικά για το σπίτι')}</option>
            {orphan && <option value={f.itemId}>{t('Το προϊόν διαγράφηκε')}</option>}
            {rooms.length > 0 && <optgroup label={t('Χώροι')}>{rooms.map((r) => <option key={r} value={ROOM + r}>{r}</option>)}</optgroup>}
            {names.length > 0 && <optgroup label={t('Προϊόντα')}>{names.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>}
          </select>
        </div>
        {!task && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-[15px] font-semibold">{t('Έχει ήδη γίνει')}</p>
            <Switch label={t('Έχει ήδη γίνει')} on={past} onChange={setPast} />
          </div>
        )}
        {past && <DoneFields value={done} onChange={setDone} disabled={busy} />}
        <div>
          <p className="label">{t('Επανάληψη')}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!f.repeatMonths} className={`chip ${f.repeatMonths ? '' : 'chip-on'}`} onClick={() => set({ repeatMonths: undefined })}>{t('Καμία')}</button>
            {REPEATS.map((n) => <button key={n} type="button" aria-pressed={f.repeatMonths === n} className={`chip ${f.repeatMonths === n ? 'chip-on' : ''}`} onClick={() => set({ repeatMonths: n })}>{repeatText(n)}</button>)}
            <label className="chip gap-2 pr-2">
              <span>{t('Άλλο')}</span>
              <OtherNumber value={f.repeatMonths} presets={REPEATS} min={1} max={MAX_REPEAT_MONTHS} onChange={(n) => set({ repeatMonths: n })}
                className="w-16 rounded-lg bg-surface-2 px-2 py-1 text-center text-base text-ink outline-hidden" label={t('Επανάληψη σε μήνες')} placeholder={t('μήνες')} />
            </label>
          </div>
        </div>
        {!past && (
          <div>
            <label className="label" htmlFor={`${id}-due`}>{f.repeatMonths ? t('Επόμενη φορά') : t('Πότε (προαιρετικά)')}</label>
            <input id={`${id}-due`} type="date" className="input" value={f.due ?? ''} onChange={(e) => set({ due: e.target.value || undefined })} />
          </div>
        )}
        <TechnicianFields value={technicians} onChange={setTechnicians} />
        <div>
          <label className="label" htmlFor={`${id}-notes`}>{t('Σημειώσεις')}</label>
          <textarea id={`${id}-notes`} className="input" rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      </div>
    </Sheet>
  );
}
