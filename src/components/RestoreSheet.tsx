/** Εισαγωγή αντιγράφου που έχει εγγραφές τις οποίες ο χρήστης έσβησε εδώ αργότερα: ποιες να επιστρέψουν. Καμία από προεπιλογή. */
import { useState } from 'react';
import type { LibraryRecord } from '@/domain/records';
import { t } from '@/i18n';
import { recordText } from './recordText';
import { Sheet } from './Sheet';
import { IconCheck } from './icons';

export function RestoreSheet({ records, onDone }: { records: LibraryRecord[]; onDone: (ids: ReadonlySet<string>) => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const every = picked.size === records.length;
  return (
    <Sheet title={t('Επαναφορά διαγραμμένων;')} onClose={() => onDone(new Set())}
      footer={(
        <div className="flex gap-2.5">
          <button type="button" className="btn btn-plain flex-1" onClick={() => onDone(new Set())}>{t('Καμία επαναφορά')}</button>
          <button type="button" className="btn btn-primary flex-1" disabled={!picked.size} onClick={() => onDone(picked)}>{t('Επαναφορά ({n})', { n: picked.size })}</button>
        </div>
      )}>
      <p className="text-[15px] leading-relaxed text-ink-2">{t('Το αντίγραφο έχει και στοιχεία που έσβησες μετά. Διάλεξε όσα θέλεις πίσω. Τα υπόλοιπα του αντιγράφου εισάγονται κανονικά.')}</p>
      {records.length > 1 && (
        <button type="button" className="btn btn-ghost -mx-3 mt-2 min-h-9 px-3 text-sm" onClick={() => setPicked(every ? new Set() : new Set(records.map((r) => r.id)))}>{every ? t('Αποεπιλογή όλων') : t('Επιλογή όλων')}</button>
      )}
      <ul className="mt-2 divide-y divide-line">
        {records.map((r) => {
          const { kind, name } = recordText(r), on = picked.has(r.id);
          return (
            <li key={r.id}>
              <button type="button" role="checkbox" aria-checked={on} className="flex min-h-14 w-full items-center gap-3 py-2 text-left" onClick={() => toggle(r.id)}>
                <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-ink-3'}`}>{on && <IconCheck />}</span>
                <span className="min-w-0"><span className="block break-words text-[15px] font-semibold">{name}</span><span className="block text-[13px] text-ink-2">{kind}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
