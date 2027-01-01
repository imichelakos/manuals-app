/** «Σάρωση ετικέτας»: ο σειριακός αριθμός από φωτογραφία πάνω στη συσκευή. Ο χρήστης διαλέγει ποιος κωδικός είναι. */
import { useState } from 'react';
import { updateItem } from '@/data/library';
import type { Item } from '@/domain/model';
import { serialCandidates } from '@/domain/serialLabel';
import { readLabel } from '@/services/labelReader';
import { t } from '@/i18n';
import { CameraPick } from '@/components/CameraPick';
import { IconCamera, IconPlus } from '@/components/icons';

export function SerialScan({ item }: { item: Item }) {
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<string[] | null>(null);
  const read = async (photo: Blob) => {
    setBusy(true);
    setFound(null);
    try { const r = await readLabel(photo); setFound(serialCandidates(r.text, r.codes, [item.model, item.sku ?? '', item.ean ?? ''])); }
    catch { setFound([]); } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 font-sans font-normal">
      <CameraPick mode="photo" disabled={busy} onCapture={(c) => void read(c.files[0]!)} className="btn btn-plain min-h-9 px-3 py-1 text-sm"><IconCamera className="text-base" />{busy ? t('Διαβάζω…') : t('Σάρωση ετικέτας')}</CameraPick>
      {found && found.length > 0 && (
        <div role="group" aria-label={t('Ποιος είναι ο σειριακός;')} className="mt-2">
          <p className="text-[13px] text-ink-2">{t('Ποιος είναι ο σειριακός;')}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {found.map((s) => <button key={s} type="button" className="chip mono gap-1 border-transparent bg-accent-soft px-2.5 py-1 text-[13px] text-accent" onClick={() => { void updateItem(item.id, (c) => ({ ...c, serial: s })); setFound(null); }}><IconPlus className="text-xs" />{s}</button>)}
          </div>
        </div>
      )}
      {found?.length === 0 && <p className="mt-1.5 text-[13px] text-ink-2" role="status">{t('Δεν βρήκα σειριακό. Δοκίμασε πιο κοντά, με την ετικέτα να γεμίζει τη φωτογραφία.')}</p>}
    </div>
  );
}
