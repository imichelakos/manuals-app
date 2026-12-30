/** Στοιχεία ενός τεχνικού του καταλόγου, και οι εργασίες που έχει αναλάβει. */
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { deleteTechnician, saveTechnician } from '@/data/technicians';
import { emptyTechnician, type Technician } from '@/domain/technician';
import type { Task } from '@/domain/task';
import { t } from '@/i18n';
import { ConfirmDelete } from '@/components/controls';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { toastDeleted } from '@/components/undoDelete';

export function TechnicianSheet({ technician, tasks, onClose }: { technician?: Technician; tasks: Task[]; onClose: () => void }) {
  const id = useId();
  const [f, setF] = useState<Technician>(() => technician ?? emptyTechnician());
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await saveTechnician({ ...f, name: f.name.trim(), phone: f.phone.trim(), specialty: f.specialty.trim(), notes: f.notes.trim() }); onClose(); }
    catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };
  const input = (key: 'name' | 'phone' | 'specialty', label: string, extra?: { inputMode?: 'tel'; placeholder?: string }) => (
    <div><label className="label" htmlFor={`${id}-${key}`}>{label}</label><input id={`${id}-${key}`} className="input" maxLength={300} autoComplete="off" {...extra} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} /></div>
  );
  return (
    <Sheet title={technician ? t('Τεχνικός') : t('Νέος τεχνικός')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || !f.name.trim()} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      <div className="space-y-3.5">
        {input('name', t('Όνομα'))}
        {input('phone', t('Τηλέφωνο'), { inputMode: 'tel' })}
        {input('specialty', t('Ειδικότητα'), { placeholder: t('π.χ. υδραυλικός') })}
        <div>
          <label className="label" htmlFor={`${id}-notes`}>{t('Σημειώσεις')}</label>
          <textarea id={`${id}-notes`} className="input" rows={3} maxLength={5000} value={f.notes} placeholder={t('π.χ. έρχεται και Σάββατο')} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          <p className="mt-1.5 text-[13px] text-ink-2">{t('Μόνο για σένα: δεν μπαίνουν στα έγγραφα που στέλνεις.')}</p>
        </div>
        {tasks.length > 0 && (
          <div>
            <p className="label">{t('Εργασίες')}</p>
            <ul className="divide-y divide-line">{tasks.map((x) => <li key={x.id}><Link to={`/tasks/${x.id}`} className="block break-words py-2.5 text-[15px] font-semibold text-accent">{x.title}</Link></li>)}</ul>
          </div>
        )}
        {technician && (
          <div className="flex justify-end">
            <ConfirmDelete label={t('Διαγραφή τεχνικού')} onConfirm={() => void deleteTechnician(technician.id).then(() => { toastDeleted(t('Ο τεχνικός διαγράφηκε'), technician.id); onClose(); })} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
