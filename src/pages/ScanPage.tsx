/**
 * Σάρωση εντύπου σε τρία βήματα: φωτογραφία του εξωφύλλου ή PDF του εγχειριδίου → ανάλυση στη συσκευή (QR/barcode,
 * κείμενο) → «Τι βρήκαμε», όπου ο χρήστης ελέγχει/διορθώνει και αποθηκεύει. Μετά ανοίγει η καρτέλα του προϊόντος: στην
 * εύρεση του ψηφιακού (φωτογραφία) ή κατευθείαν (PDF: το ψηφιακό υπάρχει ήδη).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CATEGORIES, type CategoryId } from '@/domain/categories';
import { hasDigitalManual, type Attachment, displayName, newProduct, newId, type Item, type LinkRef } from '@/domain/model';
import type { CodePayload } from '@/domain/codes';
import { QrButton, noLinkMessage } from '@/components/QrButton';
import { suggestCategory } from '@/domain/categorySuggest';
import { getItem, saveItem, useItems } from '@/data/library';
import { clearHandoff, doneShared, peekHandoff } from '@/data/sharedInbox';
import { blobStore } from '@/data/blobs';
import { dropFiles } from '@/data/records';
import { scanCover, scanPdf, warmScan, type ScanResult, type ScanStep } from '@/services/scan';
import { cropAttachment, isPdf, storeFile } from '@/services/files';
import { isWhole, type Crop } from '@/domain/crop';
import { cropImage } from '@/services/image';
import { shareManual } from '@/components/shareManual';
import { PhotoCrop } from '@/components/PhotoCrop';
import { t } from '@/i18n';
import { FilePick, IMAGE_TYPES } from '@/components/controls';
import { linkLabel, LinkIcon } from '@/components/item/Links';
import { toast } from '@/components/Toast';
import { IconBack, IconCamera, IconCrop, IconCheck, IconFile, IconImage, IconPlus, IconQr, IconSpark, IconWarn } from '@/components/icons';
import { CameraPick } from '@/components/CameraPick';
import { WebBrandLookup } from '@/components/WebBrandLookup';
import type { BrandMatch } from '@/services/wikidata';
import { enrichLinks } from '@/data/linkEnrich';

/** σταθερός κενός πίνακας (ίδια αναφορά σε κάθε render: δεν ξαναξεκινά την αναζήτηση) */
const NONE: string[] = [];

type Source = 'photo' | 'pdf';
/** preview: εικόνα εξωφύλλου (object URL)· null όταν δεν υπάρχει ακόμη (PDF πριν διαβαστεί, ή PDF χωρίς εικόνα) */
type Phase = { name: 'start' } | { name: 'working'; source: Source; preview: string | null; step: ScanStep; progress: number } | { name: 'review'; preview: string | null; result: ScanResult };

export default function ScanPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  // PDF από την Κοινοποίηση («Νέο προϊόν από αυτό το PDF»): η ανάλυση ξεκινά κατευθείαν
  const [incoming] = useState(() => peekHandoff('scan'));
  const [phase, setPhase] = useState<Phase>(incoming ? { name: 'working', source: 'pdf', preview: null, step: 'image', progress: 0 } : { name: 'start' });
  const preview = phase.name === 'start' ? null : phase.preview;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // «Προσθήκη χωρίς σάρωση»: κενό προϊόν και κατευθείαν στην καρτέλα του
  const manual = params.get('manual') === '1';
  const created = useRef(false);
  useEffect(() => {
    if (!manual || created.current) return;
    created.current = true;
    void saveItem(newProduct()).then((i) => nav(`/item/${i.id}?edit=1`, { replace: true }));
  }, [manual, nav]);

  async function start(file: File) {
    const source: Source = file.type === 'application/pdf' || (await isPdf(file)) ? 'pdf' : 'photo';
    const url = source === 'photo' ? URL.createObjectURL(file) : null;
    setPhase({ name: 'working', source, preview: url, step: 'image', progress: 0 });
    await analyze(file, source, url);
  }
  async function analyze(file: File, source: Source, url: string | null) {
    try {
      const onStep = (step: ScanStep, progress = 0) => setPhase({ name: 'working', source, preview: url, step, progress });
      const result = source === 'pdf' ? await scanPdf(file, onStep) : await scanCover(file, onStep);
      setPhase({ name: 'review', preview: url ?? (result.cover ? URL.createObjectURL(result.cover) : null), result });
    } catch {
      setPhase({ name: 'start' });
      toast(source === 'pdf' ? t('Δεν μπόρεσα να ανοίξω αυτό το PDF.') : t('Δεν μπόρεσα να ανοίξω αυτή τη φωτογραφία. Δοκίμασε άλλη.'), 'error');
    }
  }

  const analyzing = useRef(false);
  useEffect(() => {
    if (!incoming || analyzing.current) return;
    analyzing.current = true;
    clearHandoff();
    void analyze(incoming.file, 'pdf', null);
  });
  /** η εγγραφή της Κοινοποίησης φεύγει από την αναμονή μόνο όταν αποθηκευτεί το προϊόν */
  const saved = (id: string, pdf: boolean) => {
    if (incoming && pdf) void doneShared(incoming.entryId);
    const item = getItem(id);
    // ίδιο προϊόν με εγχειρίδιο το έδωσε ήδη: καμία εύρεση
    nav(pdf || (item && hasDigitalManual(item)) ? `/item/${id}` : `/item/${id}?find=1`, { replace: true });
  };

  // προθέρμανση μόλις ανοίξει η σάρωση: OCR και κωδικοί είναι έτοιμοι όταν έρθει η φωτογραφία
  useEffect(() => { if (!manual) warmScan(); }, [manual]);

  if (manual) return null;
  return (
    <div className="mx-auto max-w-xl px-4 pb-10 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <div className="flex items-center gap-1 pb-2">
        <button type="button" className="icon-btn -ml-2" onClick={() => { if (phase.name === 'review' && !incoming) setPhase({ name: 'start' }); else nav(-1); }} aria-label={t('Πίσω')}><IconBack className="text-2xl" /></button>
        <h1 className="text-xl font-extrabold">{phase.name === 'review' ? t('Τι βρήκαμε') : t('Σάρωση εντύπου')}</h1>
      </div>
      {phase.name === 'start' && <Start onPhoto={start} />}
      {phase.name === 'working' && <Working source={phase.source} preview={phase.preview} step={phase.step} progress={phase.progress} />}
      {phase.name === 'review' && <Review preview={phase.preview} result={phase.result} onRetake={(f) => void start(f)} onSaved={(id) => saved(id, !!phase.result.pdf)} />}
    </div>
  );
}

function Start({ onPhoto }: { onPhoto: (f: File) => void }) {
  const tips = [t('Η μάρκα και ο κωδικός μοντέλου'), t('Τυχόν QR ή barcode'), t('Καλό φως, χωρίς σκιές')];
  return (
    <div className="pt-2">
      <div className="card overflow-hidden">
        <div className="relative flex aspect-[4/3] items-center justify-center bg-accent-soft text-accent">
          <div className="relative flex h-[62%] w-[46%] flex-col gap-2 rounded-xl bg-surface p-3 shadow-card">
            <div className="h-2.5 w-2/3 rounded-full bg-accent/70" />
            <div className="h-1.5 w-full rounded-full bg-ink-3/30" />
            <div className="h-1.5 w-5/6 rounded-full bg-ink-3/30" />
            <IconQr className="mt-auto self-end text-3xl text-ink-2" />
          </div>
          {/* γωνίες σκόπευσης */}
          {['left-[18%] top-[10%] border-l-4 border-t-4 rounded-tl-2xl', 'right-[18%] top-[10%] border-r-4 border-t-4 rounded-tr-2xl', 'left-[18%] bottom-[10%] border-b-4 border-l-4 rounded-bl-2xl', 'right-[18%] bottom-[10%] border-b-4 border-r-4 rounded-br-2xl'].map((c) => (
            <span key={c} className={`absolute size-8 border-accent ${c}`} aria-hidden="true" />
          ))}
        </div>
        <div className="p-5">
          <h2 className="text-lg font-extrabold">{t('Φωτογράφισε το εξώφυλλο')}</h2>
          <p className="mt-1 text-sm text-ink-2">{t('Να φαίνονται καθαρά:')}</p>
          <ul className="mt-2 space-y-1.5 text-[15px]">
            {tips.map((x) => <li key={x} className="flex items-center gap-2.5"><IconCheck className="shrink-0 text-lg text-ok" />{x}</li>)}
          </ul>
        </div>
      </div>
      <CameraPick mode="photo" onCapture={(c) => onPhoto(c.files[0]!)} className="btn btn-primary mt-5 w-full py-4 text-base">
        <IconCamera className="text-2xl" />{t('Άνοιγμα κάμερας')}
      </CameraPick>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <FilePick accept={IMAGE_TYPES} onFiles={(f) => onPhoto(f[0]!)} className="btn btn-plain">
          <IconImage className="text-xl" />{t('Από τις φωτογραφίες')}
        </FilePick>
        <FilePick accept="application/pdf" onFiles={(f) => onPhoto(f[0]!)} className="btn btn-plain">
          <IconFile className="text-xl" />{t('Εισαγωγή PDF')}
        </FilePick>
      </div>
      <Link to="/scan?manual=1" replace className="btn btn-ghost mt-1.5 w-full"><IconPlus className="text-lg" />{t('Προσθήκη χωρίς σάρωση')}</Link>
      <p className="mt-4 text-center text-[13px] leading-relaxed text-ink-3">{t('Η ανάλυση γίνεται στη συσκευή σου. Η φωτογραφία ή το PDF δεν στέλνονται πουθενά.')}</p>
    </div>
  );
}

function Working({ source, preview, step, progress }: { source: Source; preview: string | null; step: ScanStep; progress: number }) {
  const order: ScanStep[] = ['image', 'codes', 'text'];
  const labels: Record<string, string> = source === 'pdf'
    ? { image: t('Ανοίγω το PDF'), codes: t('Ψάχνω QR στην πρώτη σελίδα'), text: t('Διαβάζω το κείμενο') }
    : { image: t('Ετοιμάζω τη φωτογραφία'), codes: t('Ψάχνω QR και barcode'), text: t('Διαβάζω το κείμενο') };
  const at = order.indexOf(step);
  return (
    <div className="pt-2">
      <div className="card relative overflow-hidden">
        {preview
          ? <img src={preview} alt="" className="max-h-[46dvh] w-full bg-surface-2 object-contain" />
          : <div className="flex aspect-[4/3] items-center justify-center bg-surface-2 text-7xl text-ink-3"><IconFile /></div>}
        <span className="animate-scan absolute inset-x-0 h-0.5 bg-accent shadow-[0_0_18px_4px_var(--accent)]" aria-hidden="true" />
      </div>
      <ol className="card mt-4 space-y-3 p-5" aria-live="polite">
        {order.map((s, i) => {
          const state = step === 'done' || i < at ? 'done' : i === at ? 'now' : 'todo';
          return (
            <li key={s} className={`flex items-center gap-3 text-[15px] ${state === 'todo' ? 'text-ink-3' : 'font-semibold'}`}>
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm ${state === 'done' ? 'bg-ok-soft text-ok' : state === 'now' ? 'bg-accent-soft text-accent' : 'bg-surface-2'}`}>
                {state === 'done' ? <IconCheck /> : state === 'now' ? <span className="size-2.5 animate-pulse rounded-full bg-accent" /> : null}
              </span>
              <span className="flex-1">{labels[s]}</span>
              {s === 'text' && state === 'now' && <span className="text-sm tabular-nums text-ink-2">{Math.round(progress * 100)}%</span>}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-center text-[13px] text-ink-3">{t('Την πρώτη φορά αργεί λίγο περισσότερο.')}</p>
    </div>
  );
}

type LinkCode = Extract<CodePayload, { type: 'link' }>;

/** Νέο προϊόν από τη σάρωση: φωτογραφία, PDF (αν εισήχθη), στοιχεία και οι σύνδεσμοι των QR που κράτησε ο χρήστης. */
async function saveScanned(result: ScanResult, f: { name: string; brand: string; model: string; category: CategoryId; ean?: string }, links: LinkCode[], crop: Crop | null): Promise<string> {
  const now = Date.now();
  const attachments: Item['attachments'] = [];
  if (result.cover && result.thumb) {
    const blobId = newId(), thumbId = newId();
    await blobStore.put(blobId, result.cover);
    await blobStore.put(thumbId, result.thumb);
    const whole: Attachment = { id: newId(), kind: 'cover', name: 'cover.jpg', mime: 'image/jpeg', size: result.cover.size, blobId, thumbId, addedAt: now, origin: result.pdf ? 'import' : 'scan' };
    const cut = crop && await cropAttachment(whole, crop);
    attachments.push(cut ? cut.next : whole);
    if (cut) await dropFiles(cut.stale);
  }
  // «Εισαγωγή PDF»: το ίδιο το PDF γίνεται το ψηφιακό εγχειρίδιο του προϊόντος
  if (result.pdf) attachments.push(await storeFile(result.pdf.blob, { kind: 'manual', name: result.pdf.name, origin: 'import' }));
  const item: Item = {
    ...newProduct(now), name: f.name.trim(), brand: f.brand.trim(), model: f.model.trim(), category: f.category, ean: f.ean,
    ocrText: result.text.slice(0, 20_000) || undefined,
    attachments,
    links: links.map((l): LinkRef => ({ id: newId(), url: l.url, title: linkLabel(l.kind), kind: l.kind, origin: 'qr', addedAt: now })),
  };
  const saved = await saveItem(item);
  await shareManual([saved.id]);
  void enrichLinks(saved.id, linkLabel);   // τίτλοι και εικονίδια των συνδέσμων των QR, στο παρασκήνιο
  return saved.id;
}

function Review({ preview, result, onSaved, onRetake }: { preview: string | null; result: ScanResult; onSaved: (id: string) => void; onRetake: (f: File) => void }) {
  const { found, codes } = result;
  const [brand, setBrand] = useState(found.brands[0] ?? '');
  const [model, setModel] = useState(found.models[0] ?? '');
  // χωρίς δικό του όνομα ακολουθεί μάρκα και μοντέλο· αποθηκεύεται κενό, ώστε να τα ακολουθεί και μετά (displayName)
  const [typed, setName] = useState<string | null>(found.productWord || null);
  const name = typed ?? '', auto = displayName({ name: '', brand, model });
  // κατηγορία: προτείνεται από όνομα / μάρκα / μοντέλο / κείμενο και ακολουθεί τις αλλαγές τους, μέχρι να τη διαλέξει ο χρήστης
  const library = useItems();
  const [chosenCategory, setCategory] = useState<CategoryId | null>(null);
  const category = chosenCategory ?? suggestCategory({ name, brand, model, ocrText: result.text }, library) ?? found.category;
  // κωδικοί από δεύτερη σάρωση (QR σε άλλη σελίδα από το εξώφυλλο)
  const [extra, setExtra] = useState<CodePayload[]>([]);
  const all = [...codes, ...extra];
  const links = all.flatMap((c) => (c.type === 'link' ? [c] : [])).filter((l, i, a) => a.findIndex((x) => x.url === l.url) === i);
  const ean = all.find((c) => c.type === 'ean')?.code;
  const [keep, setKeep] = useState<Set<string>>(() => new Set(codes.flatMap((c) => (c.type === 'link' ? [c.url] : []))));
  const onQr = (c: CodePayload[] | null) => {
    if (!c) return;
    const fresh = c.filter((x) => x.type !== 'link' || !links.some((l) => l.url === x.url));
    const newLinks = fresh.flatMap((x) => (x.type === 'link' ? [x.url] : []));
    if (!newLinks.length && !fresh.some((x) => x.type === 'ean')) { toast(c.length ? t('Ο σύνδεσμος υπάρχει ήδη.') : noLinkMessage(c), 'error'); return; }
    setExtra((e) => [...e, ...fresh]);
    setKeep((k) => new Set([...k, ...newLinks]));
  };
  const [busy, setBusy] = useState(false);
  // όρια της φωτογραφίας: η ανάγνωση έχει γίνει ήδη από ολόκληρη, αλλάζει μόνο ό,τι αποθηκεύεται
  const [crop, setCrop] = useState<Crop | null>(null);
  const [cutUrl, setCutUrl] = useState<string | null>(null);
  const [cropping, setCropping] = useState(false);
  useEffect(() => () => { if (cutUrl) URL.revokeObjectURL(cutUrl); }, [cutUrl]);
  const applyCrop = async (c: Crop) => {
    try { setCutUrl(isWhole(c) ? null : URL.createObjectURL((await cropImage(result.cover!, c)).thumb)); setCrop(isWhole(c) ? null : c); setCropping(false); }
    catch { toast(t('Η φωτογραφία δεν αποθηκεύτηκε.'), 'error'); }
  };
  const nothing = !found.brands.length && !found.models.length && !found.modelHints.length && !codes.length;
  // μάρκα που επιβεβαιώθηκε στο web: συμπληρώνεται (αν το πεδίο είναι κενό) και η λέξη της φεύγει από τις προτάσεις μοντέλου
  const [webMatch, setWebMatch] = useState<BrandMatch | null>(null);
  const onWebBrand = useCallback((m: BrandMatch) => { setWebMatch(m); setBrand((b) => b || m.brand); }, []);
  const modelOptions = [...found.models, ...found.modelHints].filter((m) => !webMatch || m.toLowerCase() !== webMatch.candidate.toLowerCase());

  const save = async () => {
    setBusy(true);
    try {
      const id = await saveScanned(result, { name, brand, model, category, ean }, links.filter((l) => keep.has(l.url)), crop);
      onSaved(id);
    } catch {
      setBusy(false);
      toast(t('Η αποθήκευση απέτυχε. Ίσως δεν υπάρχει ελεύθερος χώρος.'), 'error');
    }
  };



  return (
    <div className="pt-2">
      <div className="card flex items-center gap-4 p-3">
        {preview
          ? <img src={cutUrl ?? preview} alt={result.pdf ? t('Η πρώτη σελίδα του PDF') : t('Το εξώφυλλο που φωτογράφισες')} className="size-20 rounded-2xl object-cover" />
          : <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-4xl text-ink-3"><IconFile /></span>}
        <p className="text-[15px] leading-snug text-ink-2">
          {nothing
            ? <><IconWarn className="mr-1 inline text-lg text-warn" />{result.pdf ? t('Δεν αναγνώρισα μάρκα ή μοντέλο στο PDF. Συμπλήρωσέ τα εσύ — το PDF θα αποθηκευτεί ως το ψηφιακό εγχειρίδιο.') : t('Δεν αναγνώρισα μάρκα ή μοντέλο. Συμπλήρωσέ τα εσύ — ή δοκίμασε πιο κοντινή φωτογραφία.')}</>
            : <><IconSpark className="mr-1 inline text-lg text-accent" />{t('Έλεγξε ότι τα στοιχεία είναι σωστά. Μπορείς να τα αλλάξεις και αργότερα.')}</>}
        </p>
      </div>
      <div className="mt-2.5 flex gap-2.5">
        {!result.pdf && (
          <CameraPick mode="photo" onCapture={(c) => onRetake(c.files[0]!)} className="btn btn-plain flex-1">
            <IconCamera className="text-xl" />{t('Ξανά φωτογραφία')}
          </CameraPick>
        )}
        {result.cover && <button type="button" className="btn btn-plain flex-1" onClick={() => setCropping(true)}><IconCrop className="text-xl" />{t('Όρια')}</button>}
      </div>
      {cropping && result.cover && <PhotoCrop photo={result.cover} crop={crop ?? undefined} busy={false} onSave={(c) => void applyCrop(c)} onClose={() => setCropping(false)} />}

      <div className="card mt-4 space-y-4 p-5">
        <div>
          <label className="label" htmlFor="sc-brand">{t('Μάρκα')}</label>
          <input id="sc-brand" className="input" value={brand} onChange={(e) => setBrand(e.target.value)} autoComplete="off" />
          <Suggestions options={found.brands} value={brand} onPick={setBrand} />
          {!found.brands.length && <WebBrandLookup candidates={result.layout?.brandCandidates ?? NONE} onFound={onWebBrand} />}
        </div>
        <div>
          <label className="label" htmlFor="sc-model">{t('Μοντέλο')}</label>
          <input id="sc-model" className="input" value={model} onChange={(e) => setModel(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <Suggestions options={modelOptions} value={model} onPick={setModel} />
        </div>
        <div>
          <label className="label" htmlFor="sc-name">{t('Όνομα')} <span className="font-normal text-ink-3">({t('προαιρετικό')})</span></label>
          <input id="sc-name" className="input" value={typed ?? auto} onChange={(e) => setName(e.target.value)} onBlur={() => { if (!name.trim()) setName(null); }} placeholder={t('π.χ. Πλυντήριο ρούχων')} />
        </div>
        <div>
          <label className="label" htmlFor="sc-cat">{t('Κατηγορία')}</label>
          <select id="sc-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
          </select>
        </div>
      </div>

      {(links.length > 0 || ean || !result.pdf) && (
        <div className="card mt-4 p-5">
          <h2 className="section-title flex items-center gap-2"><IconQr className="text-base" />{t('Κωδικοί στο έντυπο')}</h2>
          {!links.length && !result.pdf && (
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Δεν βρήκα QR στη φωτογραφία. Αν το έντυπο έχει QR σε άλλη σελίδα, σάρωσέ το: συχνά οδηγεί στο ψηφιακό εγχειρίδιο.')}</p>
          )}
          <ul className={`space-y-2.5 ${links.length || ean ? 'mt-3' : ''}`}>
            {links.map((l) => <CodeRow key={l.url} link={l} on={keep.has(l.url)} onToggle={() => setKeep((s) => { const n = new Set(s); if (n.has(l.url)) n.delete(l.url); else n.add(l.url); return n; })} />)}
            {ean && <li className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-3 text-[15px]"><span className="text-ink-2">{t('Barcode προϊόντος')}</span><span className="ml-auto tabular-nums">{ean}</span></li>}
          </ul>
          {!result.pdf && (
            <QrButton onCodes={onQr} className="btn btn-plain mt-3 w-full">
              <IconQr className="text-xl" />{links.length ? t('Σάρωση κι άλλου QR') : t('Σάρωση QR')}
            </QrButton>
          )}
          {links.length > 0 && <p className="mt-3 text-[13px] leading-relaxed text-ink-3">{t('Οι σύνδεσμοι αποθηκεύονται στην καρτέλα. Αν κάποιος οδηγεί στο εγχειρίδιο, κατεβαίνει μόλις αποθηκεύσεις.')}</p>}
        </div>
      )}

      <button type="button" className="btn btn-primary mt-5 w-full py-4 text-base" disabled={busy} onClick={() => void save()}>
        <IconPlus className="text-xl" />{busy ? t('Αποθήκευση…') : result.pdf ? t('Αποθήκευση προϊόντος') : t('Αποθήκευση και εύρεση ψηφιακού')}
      </button>
    </div>
  );
}

function Suggestions({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  const rest = options.filter((o) => o !== value).slice(0, 5);
  if (!rest.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="text-[13px] text-ink-3">{t('Ή μήπως:')}</span>
      {rest.map((o) => <button key={o} type="button" className="chip min-h-8 px-3 text-[13px]" onClick={() => onPick(o)}>{o}</button>)}
    </div>
  );
}

function CodeRow({ link, on, onToggle }: { link: Extract<CodePayload, { type: 'link' }>; on: boolean; onToggle: () => void }) {
  return (
    <li>
      <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 transition ${on ? 'border-accent bg-accent-soft' : 'border-line'}`}>
        <span className="text-2xl text-accent"><LinkIcon kind={link.kind} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{linkLabel(link.kind)}</span>
          <span className="block truncate text-[13px] text-ink-2">{link.host}</span>
          {link.insecure && <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-warn"><IconWarn className="text-sm" />{t('Μη ασφαλής σύνδεση (http)')}</span>}
        </span>
        <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={on} onChange={onToggle} aria-label={t('Αρχειοθέτηση συνδέσμου {host}', { host: link.host })} />
      </label>
    </li>
  );
}
