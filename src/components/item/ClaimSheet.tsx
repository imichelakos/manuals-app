/**
 * «Κάτι χάλασε;»: ένα PDF για το κατάστημα ή την ασφάλεια, από όσα υπάρχουν ήδη στην καρτέλα. Δείχνει τι λείπει (ο
 * σειριακός συμπληρώνεται εδώ), δέχεται περιγραφή και φωτογραφίες της βλάβης. Όλα γίνονται στη συσκευή· το PDF φεύγει
 * μόνο αν το στείλει ο χρήστης, και μένει στα «Άλλα έγγραφα» μόνο αν το ζητήσει.
 */
import { useEffect, useMemo, useState } from 'react';
import { claimFor, type ClaimField, type ClaimKind } from '@/domain/claim';
import { today } from '@/domain/dates';
import { displayName, type Item } from '@/domain/model';
import { blobStore } from '@/data/blobs';
import { updateItem } from '@/data/library';
import { useLatest } from '@/hooks/useLatest';
import { fmtDate, t, tn } from '@/i18n';
import { showFile } from '@/services/filePreview';
import { storeFile } from '@/services/files';
import { prepareImage } from '@/services/image';
import type { PdfAppendix, PdfResult } from '@/services/pdf/writer';
import { AutoField, FilePick, IMAGE_TYPES, Segmented } from '@/components/controls';
import { IconCamera, IconCheck, IconClose, IconFile, IconImage } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { claimSpec, claimTitle, priceText } from './claimDoc';

const MAX_PHOTOS = 10;
interface Photo { url: string; blob: Blob }

export function ClaimSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const [kind, setKind] = useState<ClaimKind>('warranty');
  const [problem, setProblem] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ pdf: PdfResult; name: string; saved: boolean } | null>(null);
  const day = today();
  const claim = useMemo(() => claimFor(item, kind, day), [item, kind, day]);

  const addPhotos = async (files: File[]) => {
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) toast(t('Έως {n} φωτογραφίες.', { n: MAX_PHOTOS }), 'error');
    for (const f of files.slice(0, room)) {
      try {
        const { full } = await prepareImage(f);
        setPhotos((p) => [...p, { blob: full, url: URL.createObjectURL(full) }]);
      } catch { toast(t('Η φωτογραφία δεν μπόρεσε να διαβαστεί.'), 'error'); }
    }
  };
  // οι προσωρινές διευθύνσεις απελευθερώνονται όταν κλείσει το φύλλο
  const openUrls = useLatest(photos);
  useEffect(() => () => { for (const p of openUrls.current) URL.revokeObjectURL(p.url); }, [openUrls]);
  const removePhoto = (p: Photo) => { URL.revokeObjectURL(p.url); setPhotos((all) => all.filter((x) => x !== p)); };

  const create = async () => {
    setBusy(true);
    try {
      const files: PdfAppendix[] = photos.map((p, i) => ({ caption: t('Φωτογραφία βλάβης {n}', { n: i + 1 }), blob: p.blob }));
      const lost: string[] = [];
      for (const [i, a] of claim.receipts.entries()) {
        const caption = claim.receipts.length > 1 ? t('Παραστατικό αγοράς {n}', { n: i + 1 }) : t('Παραστατικό αγοράς');
        const blob = await blobStore.get(a.blobId);
        if (blob) files.push({ caption, blob: new Blob([blob], { type: a.mime }) }); else lost.push(caption);
      }
      const { writePdf } = await import('@/services/pdf/writer');
      const spec = (list: PdfAppendix[]) => claimSpec({ item, kind, claim, problem, today: day, files: list });
      let pdf = await writePdf(spec(files));
      // αρχείο που δεν ενσωματώνεται (π.χ. PDF με κωδικό) δεν πρέπει να αναφέρεται ως συνημμένο
      if (pdf.failed.length) pdf = { ...(await writePdf(spec(files.filter((f) => !pdf.failed.includes(f.caption))))), failed: pdf.failed };
      setMade({ pdf: { ...pdf, failed: [...lost, ...pdf.failed] }, name: `${claimTitle(kind)} ${displayName(item)}`.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 100) + '.pdf', saved: false });
    } catch { toast(t('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά.'), 'error'); } finally { setBusy(false); }
  };

  const open = async () => {
    if (!made) return;
    try { await showFile(made.pdf.blob, made.name, { title: claimTitle(kind) }); } catch { toast(t('Το αρχείο δεν μπόρεσε να ανοίξει εδώ.'), 'error'); }
  };
  const keep = async () => {
    if (!made) return;
    setBusy(true);
    try {
      const a = await storeFile(made.pdf.blob, { kind: 'other', name: made.name, origin: 'import' });
      await updateItem(item.id, (c) => ({ ...c, attachments: [...c.attachments, a] }));
      setMade({ ...made, saved: true });
      toast(t('Αποθηκεύτηκε στα «Άλλα έγγραφα».'));
    } catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); } finally { setBusy(false); }
  };

  if (made) {
    return (
      <Sheet title={t('Το PDF είναι έτοιμο')} onClose={onClose}
        footer={<button type="button" className="btn btn-primary w-full" onClick={() => void open()}>{t('Άνοιγμα και αποστολή')}</button>}>
        <p className="flex items-center gap-3 rounded-2xl bg-ok-soft p-3.5 text-[15px] font-semibold text-ok"><IconFile className="shrink-0 text-2xl" /><span className="min-w-0 break-words">{made.name}</span></p>
        {made.pdf.failed.length > 0 && (
          <p role="alert" className="mt-3 rounded-2xl bg-warn-soft p-3.5 text-[14px] text-warn">
            {t('Δεν μπήκαν στο PDF: {list}. Στείλε τα χωριστά.', { list: made.pdf.failed.join(', ') })}
          </p>
        )}
        {claim.receipts.length > 0 && <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{t('Κράτα και την πρωτότυπη απόδειξη: μπορεί να σου ζητηθεί.')}</p>}
        <button type="button" className="btn btn-plain mt-4 w-full" disabled={busy || made.saved} onClick={() => void keep()}>
          {made.saved ? <><IconCheck className="text-xl" />{t('Αποθηκεύτηκε')}</> : t('Αποθήκευση στα έγγραφα του προϊόντος')}
        </button>
        <button type="button" className="btn btn-ghost mt-1 w-full" disabled={busy} onClick={() => setMade(null)}>{t('Αλλαγές')}</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={t('Κάτι χάλασε;')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => void create()}>{busy ? t('Δημιουργία…') : t('Δημιουργία PDF')}</button>}>
      <p className="mb-3 text-[15px] leading-relaxed text-ink-2">{t('Ένα PDF με όλα τα στοιχεία, για το κατάστημα ή την ασφάλεια.')}</p>
      <Segmented label={t('Για τι χρειάζεται')} value={kind} onChange={setKind}
        options={[['warranty', t('Εγγύηση')], ['return', t('Επιστροφή')], ['insurance', t('Ασφάλεια')]]} />

      <ul className="mt-3 divide-y divide-line">
        {claim.checks.map((c) => <CheckRow key={c.field} item={item} field={c.field} present={c.present} until={claim.warranty.until} expired={claim.warranty.state === 'expired'} receipts={claim.receipts.length} />)}
      </ul>

      <label className="label mt-3" htmlFor="claim-problem">{t('Τι συνέβη;')}</label>
      <textarea id="claim-problem" className="input" rows={3} maxLength={2000} value={problem} onChange={(e) => setProblem(e.target.value)}
        placeholder={t('π.χ. δεν αδειάζει το νερό και δείχνει E18')} />

      <p className="label mt-3">{t('Φωτογραφίες της βλάβης (προαιρετικά)')}</p>
      {photos.length > 0 && (
        <ul className="mb-2.5 grid grid-cols-4 gap-2">
          {photos.map((p, i) => (
            <li key={p.url} className="relative aspect-square overflow-hidden rounded-xl bg-surface-2">
              <img src={p.url} alt={t('Φωτογραφία βλάβης {n}', { n: i + 1 })} className="size-full object-cover" />
              <button type="button" className="icon-btn absolute right-0 top-0 size-9 bg-surface" onClick={() => removePhoto(p)} aria-label={t('Αφαίρεση φωτογραφίας {n}', { n: i + 1 })}><IconClose className="text-base" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <FilePick accept={IMAGE_TYPES} capture className="btn btn-plain" onFiles={(f) => void addPhotos(f)}><IconCamera className="text-xl" />{t('Κάμερα')}</FilePick>
        <FilePick accept={IMAGE_TYPES} multiple className="btn btn-plain" onFiles={(f) => void addPhotos(f)}><IconImage className="text-xl" />{t('Φωτογραφίες')}</FilePick>
      </div>
    </Sheet>
  );
}

function CheckRow({ item, field, present, until, expired, receipts }: {
  item: Item; field: ClaimField; present: boolean; until: string | null; expired: boolean; receipts: number;
}) {
  const label = { warranty: t('Εγγύηση'), date: t('Ημερομηνία αγοράς'), price: t('Τιμή'), receipt: t('Παραστατικό αγοράς'), serial: t('Σειριακός αριθμός') }[field];
  const detail = !present ? undefined
    : field === 'warranty' ? (until ? (expired ? t('έληξε {d}', { d: fmtDate(until) }) : t('έως {d}', { d: fmtDate(until) })) : undefined)
      : field === 'date' ? fmtDate(item.purchase.date!)
        : field === 'price' ? priceText(item)
          : field === 'receipt' ? tn(receipts, '{n} αρχείο', '{n} αρχεία') : item.serial;
  const warn = !present || (field === 'warranty' && expired);
  return (
    <li className="py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><p className="text-[15px] font-semibold">{label}</p>{detail && <p className="break-words text-[13px] text-ink-2">{detail}</p>}</div>
        <span className={`badge shrink-0 ${warn ? 'badge-warn' : 'badge-ok'}`}>{!present ? t('Λείπει') : warn ? t('Έληξε') : <><IconCheck />{t('Υπάρχει')}</>}</span>
      </div>
      {field === 'serial' && !present && (
        <AutoField value={item.serial} aria-label={t('Σειριακός αριθμός')} placeholder={t('Συνήθως στην ετικέτα της συσκευής')} className="input mono mt-2" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          onCommit={(v) => void updateItem(item.id, (c) => ({ ...c, serial: v.trim() }))} />
      )}
    </li>
  );
}
