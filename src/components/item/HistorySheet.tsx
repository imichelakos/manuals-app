/** «Εξαγωγή ιστορικού» μιας συσκευής: τι θα περιέχει, και σε ποια μορφή (domain: components/item/historyDoc). */
import { useState } from 'react';
import { useTechnicians } from '@/data/technicians';
import { today } from '@/domain/dates';
import type { Item } from '@/domain/model';
import { techniciansOf } from '@/domain/technician';
import type { HistoryRow, Task } from '@/domain/task';
import { t, tn } from '@/i18n';
import { saveFile } from '@/services/platform';
import { buildPdf, pdfName } from '@/services/pdf/build';
import { Switch } from '@/components/controls';
import { PdfReady, type ReadyPdf } from '@/components/PdfReady';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { historyCsv, historyReceipts, historySpec, historyTitle, type HistoryInput } from './historyDoc';

export function HistorySheet({ item, history, open, onClose }: { item: Item; history: HistoryRow[]; open: Task[]; onClose: () => void }) {
  const technicians = useTechnicians();
  const [withCosts, setCosts] = useState(false);
  const [withTechnicians, setTechnicians] = useState(false);
  const [withReceipts, setReceipts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ReadyPdf | null>(null);
  const input: HistoryInput = { item, history, open, technicians, today: today(), withCosts, withTechnicians };
  const receipts = historyReceipts(history), title = historyTitle(item);
  const create = async () => {
    setBusy(true);
    try { setMade({ pdf: await buildPdf((files) => historySpec(input, files), withReceipts ? receipts : []), name: pdfName(title), title }); }
    catch { toast(t('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά.'), 'error'); } finally { setBusy(false); }
  };
  if (made) return <PdfReady made={made} onBack={() => setMade(null)} onClose={onClose} />;
  const option = (label: string, on: boolean, set: (v: boolean) => void, hint?: string) => (
    <div className="flex items-center justify-between gap-3">
      <div><p className="text-[15px] font-semibold">{label}</p>{hint && <p className="text-[13px] text-ink-2">{hint}</p>}</div>
      <Switch label={label} on={on} onChange={set} />
    </div>
  );
  return (
    <Sheet title={t('Εξαγωγή ιστορικού')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => void create()}>{busy ? t('Δημιουργία…') : t('Δημιουργία PDF')}</button>}>
      <p className="text-[15px] leading-relaxed text-ink-2">{t('Τι έγινε στη συσκευή και πότε, με τη σημείωση κάθε φοράς. Χρήσιμο όταν την πουλάς ή όταν έρχεται νέος τεχνικός.')}</p>
      <div className="mt-4 space-y-4">
        {(item.purchase.price !== undefined || history.some((h) => h.entry.cost !== undefined)) && option(t('Με τα κόστη'), withCosts, setCosts)}
        {history.some((h) => techniciansOf(h.task).length > 0) && option(t('Με τους τεχνικούς'), withTechnicians, setTechnicians, t('Μόνο τα ονόματα, όχι τηλέφωνα.'))}
        {receipts.length > 0 && option(t('Μαζί με τα παραστατικά'), withReceipts, setReceipts, tn(receipts.length, '{n} αρχείο', '{n} αρχεία'))}
      </div>
      <button type="button" className="btn btn-plain mt-4 w-full" onClick={() => void saveFile(historyCsv(input), pdfName(title).replace(/pdf$/, 'csv'))}>{t('Κατάλογος για Excel (CSV)')}</button>
    </Sheet>
  );
}
