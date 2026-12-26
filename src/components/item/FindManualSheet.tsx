/**
 * «Βρες το ψηφιακό εγχειρίδιο»: τέσσερις δρόμοι, από τον πιο εύκολο —
 *  1. σύνδεσμος από το QR του εντύπου, 2. έτοιμη αναζήτηση στο διαδίκτυο, 3. εισαγωγή αρχείου ή φωτογράφιση των σελίδων.
 *  (Η επικόλληση διεύθυνσης PDF αφαιρέθηκε, 25/11/2026: όποιος την έχει, έχει ήδη και το αρχείο.)
 * `autoQr` (αμέσως μετά τη σάρωση): αν ένα QR του εντύπου οδηγεί στο εγχειρίδιο, το κατέβασμα ξεκινά μόνο του —
 * πρώτα όσα είναι PDF· αν η σελίδα έχει πολλά PDF, ο χρήστης διαλέγει. Όταν αποθηκευτεί, προτείνεται η ανακύκλωση του εντύπου.
 * Το κατέβασμα δείχνει πρόοδο και ακυρώνεται· αν η διεύθυνση είναι ιστοσελίδα, προτείνονται τα PDF της (iOS).
 * Στο iOS η αναζήτηση ανοίγει στο Safari της εφαρμογής: «Αποθήκευση στο προϊόν» στην Κοινοποίηση → κατέβασμα εδώ.
 */
import { useEffect, useRef, useState } from 'react';
import { displayName, hasDigitalManual, type Item } from '@/domain/model';
import { classifyCode } from '@/domain/codes';
import { ENGINES, localManualLanguage, manualQueries } from '@/domain/manualSearch';
import { updateItem } from '@/data/library';
import { useSettings } from '@/data/settings';
import { rememberSearch } from '@/data/sharedInbox';
import { downloadPdf, pageDownloadSupported, type DownloadProgress } from '@/services/download';
import type { PdfLink } from '@/domain/pdfLinks';
import { storeFile } from '@/services/files';
import { manualBrowserAvailable, searchManual } from '@/services/manualBrowser';
import { languageName, t, userLanguages } from '@/i18n';
import { Sheet } from '@/components/Sheet';
import { ExternalLink } from '@/components/ExternalLink';
import { DOC_TYPES, FilePick } from '@/components/controls';
import { toast } from '@/components/Toast';
import { addFiles } from './Documents';
import { DownloadProgressBar, FoundPdfs, failText } from './DownloadStatus';
import { IconCamera, IconCheck, IconDownload, IconExternal, IconQr, IconRecycle, IconSearch, IconUpload } from '@/components/icons';
import { CameraPick } from '@/components/CameraPick';

/** από ποιο βήμα ξεκίνησε το κατέβασμα: εκεί φαίνονται η πρόοδος και τα PDF της σελίδας */
type Source = 'qr' | 'search';

export function FindManualSheet({ item, autoQr = false, onClose }: { item: Item; autoQr?: boolean; onClose: () => void }) {
  const { engine } = useSettings();
  // σύνδεσμοι από QR που μοιάζουν να οδηγούν στο εγχειρίδιο· όσοι κατεβαίνουν εδώ (PDF, ή σελίδα μέσω iOS)
  const fromQr = item.links.filter((l) => { const c = classifyCode(l.url); return c.type === 'link' && c.manualHint; });
  const downloadable = fromQr.filter((l) => l.kind === 'pdf' || pageDownloadSupported);
  // αμέσως μετά τη σάρωση (autoQr): το πρώτο QR του εγχειριδίου, πρώτα τα PDF — κατεβαίνει μόνο του, μία φορά
  const [autoTarget] = useState(() => (autoQr && !hasDigitalManual(item)
    ? [...downloadable].sort((a, b) => Number(b.kind === 'pdf') - Number(a.kind === 'pdf'))[0]?.url ?? null : null));
  const [busy, setBusy] = useState(autoTarget !== null);
  /** ο ιστότοπος δεν άφησε το κατέβασμα: οδηγία για χειροκίνητη αποθήκευση και εισαγωγή */
  const [blocked, setBlocked] = useState<{ from: Source; url: string } | null>(null);
  /** κατέβασμα σε εξέλιξη: από ποιο βήμα ξεκίνησε, πρόοδος, ακύρωση */
  const [progress, setProgress] = useState<{ from: Source; p: DownloadProgress | null } | null>(autoTarget ? { from: 'qr', p: null } : null);
  const abort = useRef<AbortController | null>(null);
  // το φύλλο κλείνει → το κατέβασμα σταματά
  useEffect(() => () => abort.current?.abort(), []);
  /** τα PDF που βρέθηκαν στη σελίδα που δόθηκε αντί για PDF */
  const [found, setFound] = useState<{ from: Source; page: string; links: PdfLink[] } | null>(null);
  const [saved, setSaved] = useState(false);
  const queries = manualQueries(item, engine, localManualLanguage(userLanguages()));
  const labels = { pdf: t('PDF του εγχειριδίου (αγγλικά)'), support: t('Σελίδα υποστήριξης (αγγλικά)'), local: '' };
  const labelOf = (q: (typeof queries)[number]) => (q.id === 'local' ? t('Εγχειρίδιο στα {lang}', { lang: languageName(q.lang) }) : labels[q.id]);

  /** fromList: διαλέχτηκε από τα PDF της σελίδας — η λίστα μένει (π.χ. μετά από «Άκυρο» ή για άλλο PDF) */
  const fetchPdf = (target: string, from: Source, fromList = false) => {
    setBusy(true);
    setBlocked(null);
    if (!fromList) setFound(null);
    setProgress({ from, p: null });
    return run(target, from);
  };
  /** το ίδιο το κατέβασμα και η αποθήκευση· οι αλλαγές κατάστασης γίνονται μόνο μετά το δίκτυο */
  const run = async (target: string, from: Source) => {
    const ctl = new AbortController();
    abort.current = ctl;
    const r = await downloadPdf(target, { signal: ctl.signal, onProgress: (p) => setProgress({ from, p }) });
    abort.current = null;
    setProgress(null);
    if (r.ok) {
      try {
        const a = await storeFile(r.blob, { kind: 'manual', origin: 'download', name: r.name, sourceUrl: target });
        await updateItem(item.id, (c) => ({ ...c, attachments: [...c.attachments, a] }));
        setSaved(true);
      } catch { toast(t('Το αρχείο δεν αποθηκεύτηκε. Ίσως δεν υπάρχει ελεύθερος χώρος.'), 'error'); }
    } else if (r.reason === 'cancelled') {
      // ο χρήστης ακύρωσε: τίποτα άλλο
    } else if (r.links?.length) {
      setFound({ from, page: target, links: r.links });
    } else {
      toast(failText(r.reason), 'error');
      if (r.reason === 'blocked' || r.reason === 'not-pdf' || r.reason === 'http') setBlocked({ from, url: target });
    }
    setBusy(false);
  };
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoTarget || autoStarted.current) return;
    autoStarted.current = true;
    void run(autoTarget, 'qr');
  });

  /** αναζήτηση στο Safari της εφαρμογής· ό,τι αποθηκεύσει ο χρήστης από την Κοινοποίηση κατεβαίνει εδώ */
  const search = async (target: string) => {
    rememberSearch(item.id); // αν ο χρήστης βρει το εγχειρίδιο αργότερα, από το δικό του Safari
    let saved: string | null = null;
    try { saved = await searchManual(target, t('Αποθήκευση στο προϊόν')); }
    catch { toast(t('Η αναζήτηση δεν άνοιξε. Δοκίμασε ξανά.'), 'error'); }
    if (saved) await fetchPdf(saved, 'search');
  };
  const addLocal = async (files: File[], origin: 'scan' | 'import') => {
    setBusy(true);
    const added = await addFiles(item.id, files, 'manual', origin);
    setBusy(false);
    if (added.length) setSaved(true);
  };

  if (saved) {
    return (
      <Sheet title={t('Το ψηφιακό αποθηκεύτηκε')} onClose={onClose}>
        <div className="flex flex-col items-center py-4 text-center">
          <span className="animate-pop flex size-24 items-center justify-center rounded-full bg-ok-soft text-5xl text-ok"><IconCheck /></span>
          <p className="mt-5 text-lg font-extrabold">{t('Δεν χρειάζεσαι πια το χαρτί')}</p>
          <p className="mt-1.5 max-w-xs text-[15px] leading-relaxed text-ink-2">{t('Το εγχειρίδιο είναι αποθηκευμένο στη συσκευή σου. Άνοιξέ το μία φορά για να βεβαιωθείς, και μετά ανακύκλωσε το έντυπο.')}</p>
          <button type="button" className="btn btn-primary mt-6 w-full" onClick={() => { void updateItem(item.id, (c) => ({ ...c, paper: 'recycled' })); toast(t('Σημειώθηκε ως ανακυκλωμένο')); onClose(); }}>
            <IconRecycle className="text-xl" />{t('Το ανακύκλωσα')}
          </button>
          <button type="button" className="btn btn-ghost mt-1 w-full" onClick={onClose}>{t('Όχι ακόμη')}</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={t('Βρες το ψηφιακό')} onClose={onClose}>
      <p className="text-[15px] text-ink-2">{displayName(item) || t('Συμπλήρωσε μάρκα και μοντέλο για καλύτερη αναζήτηση.')}{item.name && item.model ? <> · {item.model}</> : null}</p>

      {fromQr.length > 0 && (
        <Step n={1} title={t('Από το QR του εντύπου')} icon={<IconQr />}>
          {fromQr.map((l) => (
            <div key={l.id}>
              <p className="truncate text-[13px] text-ink-2">{l.url.replace(/^https?:\/\//, '')}</p>
              <div className="mt-2 flex gap-2">
                {downloadable.includes(l) && <button type="button" className="btn btn-soft flex-1" disabled={busy} onClick={() => void fetchPdf(l.url, 'qr')}><IconDownload className="text-lg" />{t('Κατέβασμα')}</button>}
                <ExternalLink href={l.url} className="btn btn-plain flex-1"><IconExternal className="text-lg" />{t('Άνοιγμα')}</ExternalLink>
              </div>
            </div>
          ))}
          {progress?.from === 'qr' && <DownloadProgressBar p={progress.p} onCancel={() => abort.current?.abort()} />}
          {found?.from === 'qr' && <FoundPdfs links={found.links} busy={busy} onPick={(u) => void fetchPdf(u, 'qr', true)} />}
          {blocked?.from === 'qr' && <Blocked url={blocked.url} />}
        </Step>
      )}

      <Step n={fromQr.length ? 2 : 1} title={t('Αναζήτηση στο διαδίκτυο')} icon={<IconSearch />}>
        {queries.length === 0
          ? <p className="text-sm text-ink-2">{t('Συμπλήρωσε πρώτα μάρκα, μοντέλο ή όνομα στην καρτέλα του προϊόντος.')}</p>
          : <>
            <div className="flex flex-col gap-2">
              {queries.map((q) => manualBrowserAvailable
                ? (
                  <button key={q.id} type="button" disabled={busy} className="btn btn-soft justify-between text-left" onClick={() => void search(q.url)}>
                    <span>{labelOf(q)}</span><IconSearch className="shrink-0 text-lg" />
                  </button>
                ) : (
                  <ExternalLink key={q.id} href={q.url} className="btn btn-soft justify-between text-left">
                    <span>{labelOf(q)}</span><IconExternal className="shrink-0 text-lg" />
                  </ExternalLink>
                ))}
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">{manualBrowserAvailable
              ? t('Προτίμησε τη σελίδα του κατασκευαστή. Όταν βρεις το εγχειρίδιο ή τη σελίδα του, πάτα Κοινοποίηση και «Αποθήκευση στο προϊόν».')
              : t('Ανοίγει στο {engine}. Προτίμησε τη σελίδα του κατασκευαστή. Αντίγραψε τη διεύθυνση του PDF και γύρνα εδώ.', { engine: ENGINES[engine].name })}</p>
            {progress?.from === 'search' && <DownloadProgressBar p={progress.p} onCancel={() => abort.current?.abort()} />}
            {found?.from === 'search' && <FoundPdfs links={found.links} busy={busy} onPick={(u) => void fetchPdf(u, 'search', true)} />}
            {blocked?.from === 'search' && <Blocked url={blocked.url} />}
          </>}
      </Step>

      <Step n={fromQr.length ? 3 : 2} title={t('Το έχεις ήδη ή δεν υπάρχει ψηφιακό;')} icon={<IconUpload />}>
        <div className="flex flex-col gap-2.5">
          <FilePick accept={DOC_TYPES} multiple disabled={busy} onFiles={(f) => void addLocal(f, 'import')} className="btn btn-plain"><IconUpload className="text-xl" />{t('Εισαγωγή αρχείου')}</FilePick>
          <CameraPick mode="document" disabled={busy} onCapture={(c) => void addLocal(c.files, 'scan')} className="btn btn-plain"><IconCamera className="text-xl" />{t('Φωτογράφιση σελίδας')}</CameraPick>
        </div>
      </Step>
    </Sheet>
  );
}

/** Ο ιστότοπος δεν άφησε το κατέβασμα: άνοιγμα της διεύθυνσης, αποθήκευση στα Αρχεία, εισαγωγή από κάτω. */
function Blocked({ url }: { url: string }) {
  return (
    <div className="mt-2.5 rounded-2xl bg-warn-soft p-3.5 text-[14px] leading-relaxed text-warn">
      <p>{t('Άνοιξε τη διεύθυνση, αποθήκευσε το PDF στα Αρχεία σου και μετά κάνε «Εισαγωγή αρχείου» από κάτω.')}</p>
      <ExternalLink href={url} className="btn mt-2 min-h-9 bg-surface px-3 py-1 text-sm text-ink"><IconExternal className="text-base" />{t('Άνοιγμα')}</ExternalLink>
    </div>
  );
}

function Step({ n, title, icon, children }: { n: number; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card mt-4 p-4">
      <h3 className="mb-3 flex items-center gap-2.5 text-[15px] font-bold">
        <span className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-[13px] font-extrabold text-accent" aria-hidden="true">{n}</span>
        {title}<span className="ml-auto text-xl text-ink-3">{icon}</span>
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}
