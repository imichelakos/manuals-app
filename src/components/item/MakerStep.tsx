/**
 * «Βρες το ψηφιακό» → «Στον κατασκευαστή»: η εφαρμογή ψάχνει μόνη της τον ιστότοπο της μάρκας (services/makerSearch).
 * Δεν κατεβάζει τίποτα χωρίς πάτημα. Όταν βρει μόνο τη σελίδα, ή όταν ο ιστότοπος δεν επιτρέπει αυτόματη πρόσβαση, την
 * ανοίγει ο χρήστης μέσα στην εφαρμογή και αποθηκεύει το PDF από την Κοινοποίηση.
 */
import { useEffect, useState } from 'react';
import { useLatest } from '@/hooks/useLatest';
import type { FinderInput, FinderResult } from '@/services/manualFinder';
import type { ManualCandidate } from '@/domain/manualFinder/pageManuals';
import { searchMaker, siteName } from '@/services/makerSearch';
import { IconExternal, IconGlobe, IconSearch } from '@/components/icons';
import { languageName, t, tn } from '@/i18n';
import { PdfList } from './DownloadStatus';
import { Step } from './FindStep';

/** found: υπάρχει εγχειρίδιο ή η σελίδα του · missing: τίποτα, άρα σειρά έχει η αναζήτηση στο διαδίκτυο */
export type MakerState = 'idle' | 'searching' | 'found' | 'missing';

export function MakerStep({ query, auto, busy, onState, onPick, onOpen, children }: {
  /** null: λείπει η μάρκα ή το μοντέλο */
  query: FinderInput | null; onState: (s: MakerState) => void;
  /** ξεκινά μόνη της μόλις ανοίξει το φύλλο */
  auto: boolean; busy: boolean;
  onPick: (pdf: string) => void; onOpen: (page: string) => void;
  /** η κατάσταση του κατεβάσματος που ξεκίνησε από εδώ */
  children?: React.ReactNode;
}) {
  /** 0: δεν έχει ξεκινήσει ή ακυρώθηκε· κάθε νέα προσπάθεια αυξάνει τον αριθμό */
  const [attempt, setAttempt] = useState(auto && query ? 1 : 0);
  const tell = useLatest(onState);
  const [host, setHost] = useState('');
  const [done, setDone] = useState<{ attempt: number; r: FinderResult | null; offline: boolean } | null>(null);
  useEffect(() => {
    if (!attempt || !query) return;
    const ctl = new AbortController();
    const finish = (r: FinderResult | null) => { if (ctl.signal.aborted) return; setDone({ attempt, r, offline: !navigator.onLine }); tell.current(r?.page && r.site ? 'found' : 'missing'); };
    searchMaker(query, { signal: ctl.signal, onSite: setHost }).then(finish, () => finish(null));
    return () => ctl.abort(); // «Άκυρο» ή κλείσιμο του φύλλου
  }, [attempt, query, tell]);

  const start = () => { onState('searching'); setHost(''); setAttempt((done?.attempt ?? attempt) + 1); };
  const result = attempt > 0 && done?.attempt === attempt ? done : null;
  return (
    <Step title={t('Στον κατασκευαστή')} icon={<IconGlobe />}>
      {!query ? <p className="text-sm text-ink-2">{t('Συμπλήρωσε μάρκα και μοντέλο στην καρτέλα του προϊόντος, για να ψάξω στον ιστότοπο του κατασκευαστή.')}</p>
        : !attempt ? <button type="button" className="btn btn-soft w-full" onClick={start}><IconSearch className="text-lg" />{t('Αναζήτηση στον κατασκευαστή')}</button>
        : !result ? <Searching host={host} onCancel={() => { setAttempt(0); onState('idle'); }} />
        : <Result r={result.r} offline={result.offline} brand={query.brand} busy={busy} onPick={onPick} onOpen={onOpen} onRetry={start} />}
      {children}
    </Step>
  );
}

function Searching({ host, onCancel }: { host: string; onCancel: () => void }) {
  return (
    <div role="status">
      <p className="text-[14px] text-ink-2">{host ? t('Ψάχνω στο {host}…', { host }) : t('Ψάχνω τον ιστότοπο της μάρκας…')}</p>
      <div className="my-3 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full w-1/3 animate-pulse rounded-full bg-accent" /></div>
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-ink-2">{t('Έως 1 λεπτό')}</span>
        <button type="button" className="btn btn-plain min-h-9 px-3 py-1 text-sm" onClick={onCancel}>{t('Άκυρο')}</button>
      </div>
    </div>
  );
}

const linkOf = (m: ManualCandidate) => ({ url: m.url, title: m.title, detail: [m.lang === 'multi' ? t('Πολλές γλώσσες') : m.lang && languageName(m.lang), m.short ? t('PDF · σύντομος οδηγός') : 'PDF'].filter(Boolean).join(' · ') });

/** Τα υπόλοιπα, κλειστά: με είκοσι γλώσσες στη λίστα, το σωστό χάνεται. */
function OtherLanguages({ list, open, busy, onPick }: { list: ManualCandidate[]; open: boolean; busy: boolean; onPick: (pdf: string) => void }) {
  const [shown, setShown] = useState(open);
  return (
    <div className="mt-2">
      {!open && <button type="button" aria-expanded={shown} className="btn btn-ghost min-h-9 px-1 text-sm" onClick={() => setShown(!shown)}>{shown ? t('Απόκρυψη') : tn(list.length, 'Σε {n} άλλη γλώσσα', 'Σε {n} άλλες γλώσσες')}</button>}
      {shown && <PdfList links={list.map(linkOf)} busy={busy} onPick={onPick} />}
    </div>
  );
}

function Result({ r, offline, brand, busy, onPick, onOpen, onRetry }: {
  r: FinderResult | null; offline: boolean; brand: string; busy: boolean;
  onPick: (pdf: string) => void; onOpen: (page: string) => void; onRetry: () => void;
}) {
  if (!r?.page || !r.site) {
    return (
      <div>
        <p className="text-[14px] leading-relaxed text-ink-2">{offline
          ? t('Δεν υπάρχει σύνδεση στο διαδίκτυο.')
          : t('Δεν βρήκα το εγχειρίδιο στον ιστότοπο της {brand}. Δοκίμασε την αναζήτηση από κάτω.', { brand })}</p>
        <button type="button" className="btn btn-plain mt-2 min-h-9 px-3 py-1 text-sm" onClick={onRetry}>{t('Δοκίμασε ξανά')}</button>
      </div>
    );
  }
  const { page } = r;
  const host = siteName(page);
  // ο ιστότοπος βρέθηκε μόνο από το όνομα: δεν αποδεικνύεται ότι ανήκει στη μάρκα
  const unsure = r.site.source === 'guess' && <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{t('Βρήκα τον ιστότοπο από το όνομα της μάρκας. Έλεγξε ότι είναι ο επίσημος.')}</p>;
  if (r.ok) {
    return (
      <div>
        <p className="mb-2 flex items-center gap-2 text-[13px] text-ink-2"><IconGlobe className="shrink-0 text-lg text-ok" />{t('Από το {host}', { host })}</p>
        {r.manuals.length > 0
          ? <PdfList links={r.manuals.map(linkOf)} busy={busy} onPick={onPick} />
          : <p className="mb-2 text-[14px] leading-relaxed">{t('Το εγχειρίδιο υπάρχει, αλλά όχι στη γλώσσα σου ούτε στα αγγλικά.')}</p>}
        {r.others.length > 0 && <OtherLanguages list={r.others} open={!r.manuals.length} busy={busy} onPick={onPick} />}
        {unsure}
        <button type="button" disabled={busy} className="btn btn-plain mt-2 min-h-9 px-3 py-1 text-sm" onClick={() => onOpen(page)}><IconExternal className="text-base" />{t('Σελίδα του προϊόντος')}</button>
      </div>
    );
  }
  return (
    <div>
      <p className="text-[14px] leading-relaxed text-ink-2">{r.stop === 'by-hand'
        ? t('Το εγχειρίδιο υπάρχει, αλλά ο ιστότοπος δεν επιτρέπει να το κατεβάσω αυτόματα. Άνοιξε τη σελίδα, άνοιξε το εγχειρίδιο και πάτα Κοινοποίηση και «Αποθήκευση στο προϊόν».')
        : t('Βρήκα τη σελίδα του μοντέλου. Άνοιξέ την και, όταν δεις το εγχειρίδιο, πάτα Κοινοποίηση και «Αποθήκευση στο προϊόν».')}</p>
      <button type="button" disabled={busy} className="btn btn-primary mt-2.5 w-full" onClick={() => onOpen(page)}>{t('Άνοιγμα στο {host}', { host })}</button>
      {unsure}
    </div>
  );
}
