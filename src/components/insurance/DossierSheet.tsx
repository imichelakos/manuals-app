/** «Φάκελος για τον ασφαλιστή»: PDF με το περιεχόμενο ανά χώρο (προαιρετικά και τα παραστατικά), και ο κατάλογος σε CSV. */
import { useState } from 'react';
import { today } from '@/domain/dates';
import { useEstimates } from '@/data/estimates';
import { usePolicies } from '@/data/policies';
import { t, tn } from '@/i18n';
import { saveFile } from '@/services/platform';
import { buildPdf, pdfName } from '@/services/pdf/build';
import { Switch } from '@/components/controls';
import { PdfReady, type ReadyPdf } from '@/components/PdfReady';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { useCoverage } from './CoverageCard';
import { dossierCsv, dossierSpec, receiptAppendix, type DossierInput } from './insuranceDoc';

export function DossierSheet({ onClose }: { onClose: () => void }) {
  const input: DossierInput = { coverage: useCoverage(), estimates: useEstimates(), policies: usePolicies(), today: today() };
  const receipts = receiptAppendix(input.coverage.lines.filter((l) => l.included).map((l) => l.item));
  const [withReceipts, setWithReceipts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ReadyPdf | null>(null);
  const title = t('Περιεχόμενο κατοικίας');
  const create = async () => {
    setBusy(true);
    try { setMade({ pdf: await buildPdf((files) => dossierSpec(input, files), withReceipts ? receipts : []), name: pdfName(`${title} ${input.today}`), title }); }
    catch { toast(t('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά.'), 'error'); } finally { setBusy(false); }
  };
  if (made) return <PdfReady made={made} onBack={() => setMade(null)} onClose={onClose} />;
  return (
    <Sheet title={t('Φάκελος για τον ασφαλιστή')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => void create()}>{busy ? t('Δημιουργία…') : t('Δημιουργία PDF')}</button>}>
      <p className="text-[15px] leading-relaxed text-ink-2">{t('Όλα όσα μετρούν, ανά χώρο, με αξία, σειριακό αριθμό και ημερομηνία αγοράς.')}</p>
      {receipts.length > 0 && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <div><p className="text-[15px] font-semibold">{t('Μαζί με τα παραστατικά')}</p><p className="text-[13px] text-ink-2">{tn(receipts.length, '{n} αρχείο', '{n} αρχεία')}</p></div>
          <Switch label={t('Μαζί με τα παραστατικά')} on={withReceipts} onChange={setWithReceipts} />
        </div>
      )}
      <button type="button" className="btn btn-plain mt-4 w-full" onClick={() => void saveFile(dossierCsv(input), pdfName(`${title} ${input.today}`).replace(/pdf$/, 'csv'))}>{t('Κατάλογος για Excel (CSV)')}</button>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{t('Κράτα ένα αντίγραφο και εκτός σπιτιού, π.χ. σε cloud που εμπιστεύεσαι.')}</p>
    </Sheet>
  );
}
