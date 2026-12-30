/** Ρυθμίσεις → «Πρόσφατα διαγραμμένα»: επαναφορά ή οριστική διαγραφή (domain/trash). */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { daysLeft, KEEP_DAYS } from '@/domain/trash';
import { purgeRecords, useTrash } from '@/data/records';
import { t, tn } from '@/i18n';
import { ConfirmDelete } from '@/components/controls';
import { recordText } from '@/components/recordText';
import { restore } from '@/components/undoDelete';
import { IconBack } from '@/components/icons';

export default function DeletedPage() {
  const entries = useTrash();
  const nav = useNavigate();
  const [now] = useState(() => Date.now());
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <button type="button" className="icon-btn -ml-2" onClick={() => void nav('/settings')} aria-label={t('Πίσω στις ρυθμίσεις')}><IconBack className="text-2xl" /></button>
        {entries.length > 0 && <ConfirmDelete label={t('Οριστική διαγραφή όλων')} onConfirm={() => void purgeRecords(entries.map((e) => e.record.id))} />}
      </div>
      <h1 className="pb-2 pt-1 text-[28px] font-extrabold leading-tight">{t('Πρόσφατα διαγραμμένα')}</h1>
      <p className="pb-4 text-[15px] leading-relaxed text-ink-2">{t('Ό,τι σβήνεις μένει εδώ {n} ημέρες, κρυπτογραφημένο, και μετά σβήνεται οριστικά. Δεν μπαίνει στο αντίγραφο ασφαλείας.', { n: KEEP_DAYS })}</p>
      {entries.length === 0 ? <p className="card p-6 text-center text-ink-2">{t('Δεν υπάρχει τίποτα εδώ.')}</p> : (
        <ul className="flex flex-col gap-2.5">
          {entries.map((e) => {
            const { kind, name } = recordText(e.record), files = e.record.attachments?.length ?? 0;
            return (
              <li key={e.record.id} className="card p-4" aria-label={name}>
                <p className="break-words text-[16px] font-bold">{name}</p>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  {[kind, files > 0 && tn(files, '{n} αρχείο', '{n} αρχεία'), tn(daysLeft(e, now), 'απομένει {n} ημέρα', 'απομένουν {n} ημέρες')].filter(Boolean).join(' · ')}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <button type="button" className="btn btn-soft min-h-11 px-4" onClick={() => void restore(e.record.id)}>{t('Επαναφορά')}</button>
                  <ConfirmDelete label={t('Οριστική διαγραφή: {name}', { name })} onConfirm={() => void purgeRecords([e.record.id])} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
