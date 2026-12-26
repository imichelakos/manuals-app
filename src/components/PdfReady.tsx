/** Φύλλο «Το PDF είναι έτοιμο»: άνοιγμα και αποστολή, και τι δεν μπήκε μέσα. Οι επιπλέον ενέργειες έρχονται ως children. */
import type { ReactNode } from 'react';
import type { PdfResult } from '@/services/pdf/writer';
import { showFile } from '@/services/filePreview';
import { t } from '@/i18n';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { IconFile } from './icons';

export interface ReadyPdf { pdf: PdfResult; name: string; title: string }

export function PdfReady({ made, onBack, onClose, children }: { made: ReadyPdf; onBack?: () => void; onClose: () => void; children?: ReactNode }) {
  const open = async () => {
    try { await showFile(made.pdf.blob, made.name, { title: made.title }); } catch { toast(t('Το αρχείο δεν μπόρεσε να ανοίξει εδώ.'), 'error'); }
  };
  return (
    <Sheet title={t('Το PDF είναι έτοιμο')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" onClick={() => void open()}>{t('Άνοιγμα και αποστολή')}</button>}>
      <p className="flex items-center gap-3 rounded-2xl bg-ok-soft p-3.5 text-[15px] font-semibold text-ok"><IconFile className="shrink-0 text-2xl" /><span className="min-w-0 break-words">{made.name}</span></p>
      {made.pdf.failed.length > 0 && (
        <p role="alert" className="mt-3 rounded-2xl bg-warn-soft p-3.5 text-[14px] text-warn">
          {t('Δεν μπήκαν στο PDF: {list}. Στείλε τα χωριστά.', { list: made.pdf.failed.join(', ') })}
        </p>
      )}
      {children}
      {onBack && <button type="button" className="btn btn-ghost mt-1 w-full" onClick={onBack}>{t('Αλλαγές')}</button>}
    </Sheet>
  );
}
