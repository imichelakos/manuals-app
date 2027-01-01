/** Χώρος από τη λίστα όσων υπάρχουν ήδη, ή νέος. Όχι ελεύθερο κείμενο: έτσι δεν γεννιούνται δύο γραφές του ίδιου χώρου. */
import { useState } from 'react';
import { useRooms } from '@/data/rooms';
import { sameRoom } from '@/domain/rooms';
import { t } from '@/i18n';
import { Sheet } from './Sheet';

const NEW = '\u0000new';
const COMMON = () => [t('Κουζίνα'), t('Σαλόνι'), t('Μπάνιο'), t('Υπνοδωμάτιο'), t('Γραφείο'), t('Αποθήκη'), t('Μπαλκόνι'), t('Γκαράζ')];

export function RoomSelect({ id, value, onChange }: { id: string; value: string; onChange: (room: string) => void }) {
  const { names, label } = useRooms();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const current = label(value), all = current && !names.includes(current) ? [current, ...names] : names;
  const add = (v: string) => { const room = label(v).slice(0, 300); if (!room) return; onChange(room); setAdding(false); setName(''); };
  return (
    <>
      <select id={id} className="input" value={current} onChange={(e) => (e.target.value === NEW ? setAdding(true) : onChange(e.target.value))}>
        <option value="">—</option>
        {all.map((r) => <option key={r} value={r}>{r}</option>)}
        <option value={NEW}>{t('Νέος χώρος…')}</option>
      </select>
      {adding && (
        <Sheet title={t('Νέος χώρος')} onClose={() => setAdding(false)}
          footer={<button type="button" className="btn btn-primary w-full" disabled={!name.trim()} onClick={() => add(name)}>{t('Προσθήκη')}</button>}>
          <label className="label" htmlFor={`${id}-new`}>{t('Όνομα')}</label>
          <input id={`${id}-new`} className="input" maxLength={300} value={name} placeholder={t('π.χ. Μπαλκόνι')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(name); }} />
          <div className="mt-3 flex flex-wrap gap-2">
            {COMMON().filter((r) => !names.some((n) => sameRoom(n, r))).map((r) => <button key={r} type="button" className="chip" onClick={() => add(r)}>{r}</button>)}
          </div>
        </Sheet>
      )}
    </>
  );
}
