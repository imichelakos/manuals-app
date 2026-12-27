/** Τα στοιχεία μιας φοράς που έγινε η εργασία: ημερομηνία, και προαιρετικά κόστος, σημείωση, απόδειξη (σάρωση ή αρχείο). */
import { useId, useState } from 'react';
import { newId, type Attachment } from '@/domain/model';
import { amountInput, COMMON_CURRENCIES, parseAmount } from '@/domain/currency';
import { today } from '@/domain/dates';
import type { TaskDone } from '@/domain/task';
import { getSettings, lastCurrency, setSettings } from '@/data/settings';
import { t } from '@/i18n';
import { CameraPick } from '@/components/CameraPick';
import { DOC_TYPES, FilePick } from '@/components/controls';
import { storeFiles } from '@/components/FileRow';
import { IconCamera, IconClose, IconUpload } from '@/components/icons';

interface NewFile { file: File; origin: Attachment['origin'] }
export interface DoneDraft { id: string; date: string; cost: string; currency: string; note: string; kept: string[]; files: NewFile[] }

export const doneDraft = (e?: TaskDone): DoneDraft =>
  ({ id: e?.id ?? newId(), date: e?.date ?? today(), cost: amountInput(e?.cost), currency: e?.currency ?? lastCurrency(getSettings()), note: e?.note ?? '', kept: e?.files ?? [], files: [] });

/** Αποθηκεύει τα νέα αρχεία και δίνει την καταχώριση μαζί με τα συνημμένα που πρέπει να μπουν στην εργασία. */
export async function commitDone(d: DoneDraft): Promise<{ entry: TaskDone; added: Attachment[] }> {
  const added: Attachment[] = [];
  for (const { file, origin } of d.files) added.push(...await storeFiles([file], { kind: 'receipt', origin, fallbackName: t('Απόδειξη') }));
  const cost = parseAmount(d.cost) ?? undefined;
  return { entry: { id: d.id, date: d.date, cost, currency: cost === undefined ? undefined : d.currency, note: d.note.trim().slice(0, 2000), files: [...d.kept, ...added.map((a) => a.id)] }, added };
}

export function DoneFields({ value: d, onChange, disabled }: { value: DoneDraft; onChange: (d: DoneDraft) => void; disabled?: boolean }) {
  const id = useId();
  const [seen] = useState(today());
  const add = (files: File[], origin: Attachment['origin']) => onChange({ ...d, files: [...d.files, ...files.map((file) => ({ file, origin }))] });
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor={`${id}-date`}>{t('Πότε έγινε')}</label>
        <input id={`${id}-date`} type="date" className="input" max={seen} value={d.date} onChange={(e) => { if (e.target.value) onChange({ ...d, date: e.target.value }); }} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-3">
        <div>
          <label className="label" htmlFor={`${id}-cost`}>{t('Κόστος (προαιρετικά)')}</label>
          <input id={`${id}-cost`} className="input" inputMode="decimal" value={d.cost} onChange={(e) => onChange({ ...d, cost: e.target.value })} />
        </div>
        <select aria-label={t('Νόμισμα')} className="input px-2" value={d.currency} onChange={(e) => { setSettings({ currency: e.target.value }); onChange({ ...d, currency: e.target.value }); }}>
          {[...new Set([d.currency, ...COMMON_CURRENCIES])].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${id}-note`}>{t('Σημείωση (προαιρετικά)')}</label>
        <input id={`${id}-note`} className="input" maxLength={2000} value={d.note} placeholder={t('π.χ. άλλαξε η αντλία')} onChange={(e) => onChange({ ...d, note: e.target.value })} />
      </div>
      <div>
        <p className="label">{t('Απόδειξη (προαιρετικά)')}</p>
        {d.files.length > 0 && (
          <ul className="mb-2.5 space-y-2">
            {d.files.map((f, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-2xl bg-surface-2 py-1 pl-3.5 pr-1 text-[14px] font-semibold">
                <span className="min-w-0 truncate">{f.file.name || t('Απόδειξη')}</span>
                <button type="button" className="icon-btn size-9 shrink-0" aria-label={t('Αφαίρεση {name}', { name: f.file.name || t('Απόδειξη') })} onClick={() => onChange({ ...d, files: d.files.filter((x) => x !== f) })}><IconClose className="text-lg" /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <CameraPick mode="document" disabled={disabled} className="btn btn-plain" onCapture={(c) => add(c.files, 'scan')}><IconCamera className="text-xl" />{t('Σάρωση')}</CameraPick>
          <FilePick accept={DOC_TYPES} multiple disabled={disabled} className="btn btn-plain" onFiles={(f) => add(f, 'import')}><IconUpload className="text-xl" />{t('Αρχείο')}</FilePick>
        </div>
      </div>
    </div>
  );
}
