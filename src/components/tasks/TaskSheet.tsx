/** Νέα εργασία ή αλλαγή στοιχείων. Νέα που έχει ήδη γίνει (π.χ. περσινή επισκευή) γράφεται κατευθείαν στο ιστορικό. */
import { useId, useState } from 'react';
import { useItems } from '@/data/library';
import { saveTask, updateTask } from '@/data/tasks';
import { addMonths, today } from '@/domain/dates';
import { displayName } from '@/domain/model';
import { emptyTask, MAX_REPEAT_MONTHS, withDone, type Task, type TaskKind } from '@/domain/task';
import { locale, t } from '@/i18n';
import { OtherNumber, Segmented, Switch } from '@/components/controls';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { commitDone, DoneFields, doneDraft } from './DoneFields';
import { repeatText, taskKindLabel } from './taskText';

const REPEATS = [1, 3, 6, 12] as const;
const ROOM = 'room:';

export function TaskSheet({ task, preset, onClose }: { task?: Task; preset?: Partial<Pick<Task, 'itemId' | 'kind'>>; onClose: () => void }) {
  const id = useId();
  const items = useItems();
  const [f, setF] = useState<Task>(() => task ?? { ...emptyTask(), ...preset });
  const [past, setPast] = useState(false);
  const [done, setDone] = useState(() => doneDraft());
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Task>) => setF((c) => ({ ...c, ...p }));
  const byName = (a: string, b: string) => a.localeCompare(b, locale());
  const rooms = [...new Set([...items.map((i) => i.room.trim()), f.room].filter(Boolean))].sort(byName);
  const names = items.map((i) => ({ id: i.id, name: displayName(i) || t('Χωρίς όνομα') })).sort((a, b) => byName(a.name, b.name));
  const orphan = f.itemId && !items.some((i) => i.id === f.itemId);

  const save = async () => {
    setBusy(true);
    try {
      const { kind, itemId, repeatMonths, notes } = f;
      const last = f.done.map((d) => d.date).sort().at(-1) ?? today();
      const fields = {
        kind, itemId, repeatMonths, notes: notes.trim().slice(0, 5000), title: f.title.trim(), room: itemId ? '' : f.room.trim(), technician: f.technician.trim(), phone: f.phone.trim(),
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

  const input = (key: 'technician' | 'phone', label: string, extra?: { inputMode: 'tel' }) => (
    <div className="min-w-0"><label className="label" htmlFor={`${id}-${key}`}>{label}</label><input id={`${id}-${key}`} className="input" maxLength={300} {...extra} value={f[key]} onChange={(e) => set({ [key]: e.target.value })} /></div>
  );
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
          <select id={`${id}-place`} className="input" value={f.itemId ?? (f.room ? ROOM + f.room : '')}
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
        <div className="grid grid-cols-2 gap-3">{input('technician', t('Τεχνικός'))}{input('phone', t('Τηλέφωνο'), { inputMode: 'tel' })}</div>
        <div>
          <label className="label" htmlFor={`${id}-notes`}>{t('Σημειώσεις')}</label>
          <textarea id={`${id}-notes`} className="input" rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      </div>
    </Sheet>
  );
}
