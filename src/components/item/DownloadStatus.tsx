/** Κοινά στοιχεία για το κατέβασμα ενός PDF: μήνυμα αποτυχίας, πρόοδος με «Άκυρο», τα PDF που βρέθηκαν σε ιστοσελίδα. */
import type { DownloadFailure, DownloadProgress } from '@/services/download';
import type { PdfLink } from '@/domain/pdfLinks';
import { prettySize } from '@/services/files';
import { IconDownload } from '@/components/icons';
import { fmtPercent, t } from '@/i18n';

export const failText = (r: DownloadFailure): string =>
  r === 'bad-url' ? t('Αυτή δεν μοιάζει με διεύθυνση ιστοσελίδας.')
    : r === 'insecure' ? t('Κατεβάζω μόνο από ασφαλείς διευθύνσεις (https).')
    : r === 'not-pdf' ? t('Η διεύθυνση δεν δίνει αρχείο PDF — ίσως είναι η σελίδα που το περιέχει.')
    : r === 'too-big' ? t('Το αρχείο είναι πολύ μεγάλο (όριο 200 MB).')
    : r === 'http' ? t('Ο ιστότοπος απάντησε με σφάλμα — ίσως η διεύθυνση δεν ισχύει πια.')
    : r === 'network' ? t('Το κατέβασμα απέτυχε. Έλεγξε τη σύνδεση και δοκίμασε ξανά.')
    : t('Ο ιστότοπος δεν επιτρέπει απευθείας κατέβασμα από την εφαρμογή.');

/**
 * Πρόοδος κατεβάσματος: μπάρα και «Κατεβάζω… 42%», με «Άκυρο». Όταν ο ιστότοπος δεν δηλώνει μέγεθος: μπάρα που κινείται
 * και τα MB ως τώρα.
 */
export function DownloadProgressBar({ p, onCancel }: { p: DownloadProgress | null; onCancel: () => void }) {
  const share = p?.total ? Math.min(1, p.bytes / p.total) : null;
  const amount = share !== null ? fmtPercent(share) : p ? prettySize(p.bytes) : '';
  return (
    <div className="mt-2.5 rounded-2xl bg-surface-2 p-3" role="status">
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[14px] font-semibold">{amount ? t('Κατεβάζω… {amount}', { amount }) : t('Κατεβάζω…')}</span>
        <button type="button" className="btn btn-plain min-h-9 px-3 py-1 text-sm" onClick={onCancel}>{t('Άκυρο')}</button>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={t('Πρόοδος κατεβάσματος')}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={share !== null ? Math.round(share * 100) : undefined}>
        {share !== null
          ? <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${share * 100}%` }} />
          : <div className="h-full w-1/3 animate-pulse rounded-full bg-accent" />}
      </div>
    </div>
  );
}

/** Η διεύθυνση ήταν ιστοσελίδα: τα PDF που βρέθηκαν σε αυτήν· πάτημα → κατέβασμα. */
export function FoundPdfs({ links, busy, onPick }: { links: PdfLink[]; busy: boolean; onPick: (url: string) => void }) {
  return (
    <div className="mt-2.5 rounded-2xl bg-surface-2 p-3">
      <p className="text-[14px] leading-snug">{t('Η διεύθυνση είναι ιστοσελίδα. Βρήκα σε αυτήν αυτά τα PDF — διάλεξε το εγχειρίδιο:')}</p>
      <div className="mt-2"><PdfList links={links.map((l) => ({ ...l, detail: l.url.replace(/^https:\/\//, '') }))} busy={busy} onPick={onPick} /></div>
    </div>
  );
}

/** Λίστα PDF για κατέβασμα· detail: η δεύτερη γραμμή. */
export function PdfList({ links, busy, onPick }: { links: (PdfLink & { detail: string })[]; busy: boolean; onPick: (url: string) => void }) {
  return (
    <ul className="space-y-1.5">
      {links.map((l) => (
        <li key={l.url}>
          <button type="button" disabled={busy} onClick={() => onPick(l.url)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface p-2.5 text-left disabled:opacity-50">
            <IconDownload className="shrink-0 text-lg text-accent" />
            <span className="min-w-0">
              <span className="line-clamp-2 break-words text-[14px] font-semibold leading-snug">{l.title}</span>
              <span className="block truncate text-[12px] text-ink-2">{l.detail}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
