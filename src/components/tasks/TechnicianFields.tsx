/** Οι τεχνικοί μιας εργασίας στη φόρμα: όνομα και τηλέφωνο, προτάσεις από τον κατάλογο, και δεύτερος αν χρειάζεται. */
import { useId } from 'react';
import { useTechnicians } from '@/data/technicians';
import { MAX_TASK_TECHNICIANS, type TaskTechnician } from '@/domain/technician';
import { compareText, t } from '@/i18n';
import { IconClose, IconPlus } from '@/components/icons';

const EMPTY: TaskTechnician = { name: '', phone: '' };

export function TechnicianFields({ value, onChange }: { value: TaskTechnician[]; onChange: (v: TaskTechnician[]) => void }) {
  const id = useId();
  const rows = value.length ? value : [EMPTY];
  const known = useTechnicians().filter((c) => !rows.some((r) => r.id === c.id)).sort((a, b) => compareText(a.name, b.name));
  const set = (i: number, p: Partial<TaskTechnician>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const pick = (x: TaskTechnician) => {
    const blank = rows.findIndex((r) => !r.name.trim() && !r.phone.trim());
    onChange(blank >= 0 ? rows.map((r, k) => (k === blank ? x : r)) : [...rows, x]);
  };
  return (
    <div role="group" aria-label={t('Τεχνικοί')} className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="flex items-end gap-3">
          <div className="min-w-0 flex-1"><label className="label" htmlFor={`${id}-n${i}`}>{t('Τεχνικός')}</label>
            {/* άλλο όνομα = άλλος άνθρωπος: ο σύνδεσμος με τον κατάλογο ξαναβρίσκεται στην αποθήκευση */}
            <input id={`${id}-n${i}`} className="input" maxLength={300} autoComplete="off" value={r.name} onChange={(e) => set(i, { name: e.target.value, id: undefined })} /></div>
          <div className="min-w-0 flex-1"><label className="label" htmlFor={`${id}-p${i}`}>{t('Τηλέφωνο')}</label>
            <input id={`${id}-p${i}`} className="input" inputMode="tel" maxLength={300} autoComplete="off" value={r.phone} onChange={(e) => set(i, { phone: e.target.value })} /></div>
          {rows.length > 1 && <button type="button" className="icon-btn -mr-2 shrink-0" aria-label={t('Αφαίρεση {name}', { name: r.name || t('Τεχνικός') })} onClick={() => onChange(rows.filter((_, k) => k !== i))}><IconClose className="text-lg" /></button>}
        </div>
      ))}
      {known.length > 0 && rows.length < MAX_TASK_TECHNICIANS && (
        <div className="flex flex-wrap gap-2">
          {known.slice(0, 8).map((c) => <button key={c.id} type="button" className="chip" aria-label={t('Από τον κατάλογο: {name}', { name: c.name })} onClick={() => pick({ id: c.id, name: c.name, phone: c.phone })}>{[c.name, c.specialty].filter(Boolean).join(' · ')}</button>)}
        </div>
      )}
      {rows.length < MAX_TASK_TECHNICIANS && rows.every((r) => r.name.trim() || r.phone.trim()) && (
        <button type="button" className="btn btn-ghost -mx-3 min-h-9 px-3 text-sm" onClick={() => onChange([...rows, EMPTY])}><IconPlus className="text-lg" />{t('Κι άλλος τεχνικός')}</button>
      )}
    </div>
  );
}
