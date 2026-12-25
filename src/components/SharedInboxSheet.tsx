/**
 * «Νέο έγγραφο»: ό,τι έστειλε ο χρήστης από την Κοινοποίηση άλλης εφαρμογής. Τι είναι και σε ποιο προϊόν πάει· πρώτο το
 * προϊόν της τελευταίας αναζήτησης. Αν ήρθε ιστοσελίδα, πρώτα βρίσκεται και κατεβαίνει το PDF της.
 * - Παραστατικό → στην ενότητα «Παραστατικό» του προϊόντος (ίδιος έλεγχος, ίδιες προτάσεις πεδίων).
 * - Νέο προϊόν από εγχειρίδιο PDF → στη σάρωση (αναγνώριση μάρκας και μοντέλου)· αλλιώς κενή καρτέλα με το έγγραφο.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { displayName, newProduct, type AttachmentKind, type Item } from '@/domain/model';
import { buildIndex, search, NO_FILTERS } from '@/domain/search';
import { today } from '@/domain/dates';
import type { PdfLink } from '@/domain/pdfLinks';
import { saveItem, useItems } from '@/data/library';
import { doneShared, handOver, lastSearchedItem, openSharedInbox, postponeSharedInbox, useSharedInbox } from '@/data/sharedInbox';
import { readShared, type SharedEntry } from '@/services/sharedInbox';
import { downloadPdf, type DownloadProgress } from '@/services/download';
import { previewAvailable, previewFile } from '@/services/filePreview';
import { isPdf, prettySize } from '@/services/files';
import { compareText, t, tn } from '@/i18n';
import { Sheet } from './Sheet';
import { Thumb } from './Thumb';
import { ConfirmDelete } from './controls';
import { toast } from './Toast';
import { IconFile, IconPlus, IconSearch } from './icons';
import { addFiles } from './item/Documents';
import { DownloadProgressBar, FoundPdfs, failText } from './item/DownloadStatus';

/** πόσα προϊόντα φαίνονται χωρίς αναζήτηση */
const SHOWN = 6;
const NEW = 'new';
type DocKind = Extract<AttachmentKind, 'manual' | 'receipt' | 'other'>;
const hostOf = (url: string) => { try { return new URL(url).host.replace(/^www\./, ''); } catch { return url; } };

export function SharedInboxSheet() {
  const { entries, open } = useSharedInbox();
  const entry = entries[0];
  if (!open || !entry) return null;
  return <EntrySheet key={entry.id} entry={entry} more={entries.length - 1} />;
}

/** Βιβλιοθήκη: έγγραφα που έμειναν για αργότερα. */
export function SharedInboxBanner() {
  const { entries } = useSharedInbox();
  if (!entries.length) return null;
  return (
    <button type="button" onClick={openSharedInbox} className="mb-3 flex w-full items-center gap-3 rounded-3xl bg-accent-soft p-3.5 text-left">
      <IconFile className="shrink-0 text-2xl text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{tn(entries.length, '{n} έγγραφο περιμένει', '{n} έγγραφα περιμένουν')}</span>
        <span className="block text-[13px] text-ink-2">{t('Διάλεξε σε ποιο προϊόν θα μπει')}</span>
      </span>
      <span className="font-semibold text-accent">{t('Άνοιγμα')}</span>
    </button>
  );
}

/** Το αρχείο της εγγραφής: τοπικό, ή το PDF που κατεβαίνει από τη διεύθυνση. */
function useEntryFile(entry: SharedEntry) {
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string>();
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [links, setLinks] = useState<PdfLink[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const download = async (url: string) => {
    const ctl = new AbortController();
    abort.current = ctl;
    const r = await downloadPdf(url, { signal: ctl.signal, onProgress: (p) => setProgress(p) });
    abort.current = null;
    if (r.ok) { setFile(new File([r.blob], r.name, { type: 'application/pdf' })); setSourceUrl(url); setLinks([]); }
    else if (r.links?.length) setLinks(r.links);
    else if (r.reason === 'cancelled') setError(t('Το κατέβασμα σταμάτησε.'));
    else setError(r.reason === 'not-pdf' ? t('Δεν βρήκα PDF σε αυτή τη σελίδα.') : failText(r.reason));
    setBusy(false);
  };
  const start = (url: string) => { setBusy(true); setError(null); setProgress(null); void download(url); };

  const load = async () => {
    if (entry.kind === 'link') { await download(entry.url); return; }
    try { setFile(await readShared(entry)); } catch { setError(t('Το αρχείο δεν βρέθηκε σε αυτή τη συσκευή.')); }
    setBusy(false);
  };
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  });
  return { file, sourceUrl, progress, links, busy, error, start, cancel: () => abort.current?.abort() };
}

function EntrySheet({ entry, more }: { entry: SharedEntry; more: number }) {
  const nav = useNavigate();
  const items = useItems();
  const { file, sourceUrl, progress, links, busy, error, start, cancel } = useEntryFile(entry);
  const image = entry.kind === 'file' && !!entry.mime?.startsWith('image/');
  const [kind, setKind] = useState<DocKind>(image ? 'receipt' : 'manual');
  const [last] = useState(lastSearchedItem);
  const [target, setTarget] = useState<string | null>(() => (items.some((i) => i.id === last) ? last : null));
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const q = useDeferredValue(query);
  const index = useMemo(() => buildIndex(items, { compare: compareText, label: t }), [items]);
  const shown = useMemo(() => {
    if (q.trim()) return search(index, { query: q, filters: NO_FILTERS, sort: 'relevance', today: today() });
    // πρώτα το προϊόν της τελευταίας αναζήτησης, μετά όσα άλλαξαν πρόσφατα
    return [...items].sort((a, b) => Number(b.id === last) - Number(a.id === last) || b.updatedAt - a.updatedAt).slice(0, SHOWN);
  }, [index, items, last, q]);
  const chosen = items.find((i) => i.id === target);

  const go = (itemId: string, search = '') => nav(`/item/${itemId}${search}`, { state: { shared: entry.id } });
  /** αποθήκευση στο προϊόν· true αν μπήκε */
  const attach = async (item: Item, f: File) => {
    const added = await addFiles(item.id, [f], kind, sourceUrl ? 'download' : 'import', sourceUrl);
    if (added.length) await doneShared(entry.id);
    return added.length > 0;
  };
  const save = async () => {
    if (!file || !target) return;
    setSaving(true);
    try {
      if (target === NEW && kind === 'manual' && (await isPdf(file))) {
        handOver({ to: 'scan', entryId: entry.id, file });
        nav('/scan', { state: { shared: entry.id } });
        return;
      }
      const item = target === NEW ? await saveItem(newProduct()) : chosen;
      if (!item) return;
      if (kind === 'receipt') {
        postponeSharedInbox(); // μένει σε αναμονή μέχρι να ελεγχθεί και να αποθηκευτεί στην καρτέλα
        handOver({ to: 'receipt', entryId: entry.id, file, itemId: item.id });
        go(item.id, target === NEW ? '?edit=1' : '');
      } else if (await attach(item, file)) {
        toast(t('Αποθηκεύτηκε στο προϊόν'));
        go(item.id, target === NEW ? '?edit=1' : '');
      }
    } catch { toast(t('Η αποθήκευση απέτυχε. Ίσως δεν υπάρχει ελεύθερος χώρος.'), 'error'); }
    finally { setSaving(false); }
  };

  const title = file?.name ?? (entry.name || (entry.kind === 'link' ? hostOf(entry.url) : t('Έγγραφο')));
  const detail = file ? `${image ? t('Εικόνα') : 'PDF'} · ${prettySize(file.size)}` : entry.kind === 'link' ? hostOf(entry.url) : '';
  const kinds: [DocKind, string][] = [['manual', t('Εγχειρίδιο')], ['receipt', t('Παραστατικό')], ['other', t('Άλλο έγγραφο')]];
  const canPreview = !!file && previewAvailable;

  return (
    <Sheet title={more ? t('Νέο έγγραφο (1 από {n})', { n: more + 1 }) : t('Νέο έγγραφο')} onClose={postponeSharedInbox}
      footer={(
        <div>
          <button type="button" className="btn btn-primary w-full" disabled={!file || !target || saving} onClick={() => void save()}>
            <span className="truncate">{saving ? t('Αποθήκευση…') : target === NEW ? t('Συνέχεια σε νέο προϊόν') : chosen ? t('Αποθήκευση στο «{name}»', { name: displayName(chosen) || t('Χωρίς όνομα') }) : t('Διάλεξε προϊόν')}</span>
          </button>
          <button type="button" className="btn btn-ghost mt-1 w-full" onClick={postponeSharedInbox}>{t('Αργότερα')}</button>
        </div>
      )}>
      <div className="flex items-center gap-1 rounded-2xl bg-surface-2 p-2">
        <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" disabled={!canPreview}
          onClick={() => { if (file) void previewFile(file, file.name, { title: file.name }).catch(() => toast(t('Το αρχείο δεν μπόρεσε να ανοίξει εδώ.'), 'error')); }}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface text-2xl text-accent"><IconFile /></span>
          <span className="min-w-0">
            <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{title}</span>
            <span className="block text-[13px] text-ink-2">{canPreview ? t('{detail} · πάτησε για προβολή', { detail }) : detail}</span>
          </span>
        </button>
        <ConfirmDelete label={t('Διαγραφή αρχείου {name}', { name: title })} onConfirm={() => void doneShared(entry.id)} />
      </div>

      {entry.kind === 'link' && busy && <DownloadProgressBar p={progress} onCancel={cancel} />}
      {links.length > 0 && <FoundPdfs links={links} busy={busy} onPick={start} />}
      {error && (
        <div className="mt-2.5 rounded-2xl bg-warn-soft p-3.5 text-[14px] text-warn" role="alert">
          <p>{error}</p>
          {entry.kind === 'link' && <button type="button" className="btn mt-2 min-h-9 bg-surface px-3 py-1 text-sm text-ink" onClick={() => start(entry.url)}>{t('Δοκίμασε ξανά')}</button>}
        </div>
      )}

      <h3 className="mt-4 text-[13px] font-semibold text-ink-2">{t('Τι είναι;')}</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {kinds.map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} className={`chip ${kind === k ? 'chip-on' : ''}`} onClick={() => setKind(k)}>{label}</button>)}
      </div>

      <h3 className="mt-4 text-[13px] font-semibold text-ink-2" id="shared-target">{t('Σε ποιο προϊόν;')}</h3>
      {items.length > SHOWN && (
        <div className="relative mt-2">
          <IconSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-ink-3" />
          <input type="search" autoComplete="off" className="input rounded-full pl-11" aria-label={t('Αναζήτηση')} placeholder={t('Όνομα, μάρκα, μοντέλο…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}
      <div role="radiogroup" aria-labelledby="shared-target" className="mt-2 space-y-2 pb-1">
        {shown.map((i) => (
          <Choice key={i.id} on={target === i.id} onPick={() => setTarget(i.id)} icon={<Thumb item={i} className="size-11 rounded-xl" />}
            title={displayName(i) || t('Χωρίς όνομα')}
            sub={[i.id === last && t('τελευταία αναζήτηση'), i.name && [i.brand, i.model].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')} />
        ))}
        <Choice on={target === NEW} onPick={() => setTarget(NEW)} title={kind === 'manual' && !image ? t('Νέο προϊόν από αυτό το PDF') : t('Νέο προϊόν')}
          icon={<span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-xl text-accent"><IconPlus /></span>} />
      </div>
    </Sheet>
  );
}

function Choice({ on, onPick, icon, title, sub }: { on: boolean; onPick: () => void; icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick}
      className={`flex w-full items-center gap-3 rounded-2xl border-2 p-2.5 text-left transition ${on ? 'border-accent bg-accent-soft' : 'border-transparent bg-surface'}`}>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        {sub && <span className="block truncate text-[13px] text-ink-2">{sub}</span>}
      </span>
      <span className={`size-5 shrink-0 rounded-full border-2 ${on ? 'border-[6px] border-accent' : 'border-ink-3'}`} aria-hidden="true" />
    </button>
  );
}
