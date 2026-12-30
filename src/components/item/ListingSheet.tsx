/** «Ετοίμασε αγγελία»: κείμενο και φωτογραφίες για οποιαδήποτε πλατφόρμα μεταχειρισμένων. Η ανάρτηση γίνεται από τον χρήστη. */
import { useEffect, useState } from 'react';
import { blobStore } from '@/data/blobs';
import { lastCurrency, useSettings } from '@/data/settings';
import { useTasks } from '@/data/tasks';
import { appraisalsOf } from '@/domain/appraisal';
import { parseAmount } from '@/domain/currency';
import { today } from '@/domain/dates';
import { usedPriceUrl } from '@/domain/manualSearch';
import { coverOf, hasReceipt, type Item } from '@/domain/model';
import { repairCurrency } from '@/domain/repairChoice';
import { fmtMoney, getLang, t } from '@/i18n';
import { shareListing } from '@/services/platform';
import { Switch } from '@/components/controls';
import { ExternalLink } from '@/components/ExternalLink';
import { IconExternal } from '@/components/icons';
import { PhotoPick, usePhotos } from '@/components/PhotoPick';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { conditionLabel, conditions, listingBody, listingTitle, type Condition } from './listingText';

const MAX_PHOTOS = 10;

export function ListingSheet({ item, onClose, onSold }: { item: Item; onClose: () => void; onSold: (amount: string) => void }) {
  const settings = useSettings(), tasks = useTasks(), currency = repairCurrency(item, lastCurrency(settings));
  const repaired = tasks.some((x) => x.itemId === item.id && x.kind === 'repair' && x.done.length > 0);
  const [condition, setCondition] = useState<Condition>('good');
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [receipt, setReceipt] = useState(hasReceipt(item));
  const [repairs, setRepairs] = useState(repaired);
  const [appraisal, setAppraisal] = useState(false);
  const [title, setTitle] = useState(() => listingTitle(item));
  const [own, setOwn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const photos = usePhotos(MAX_PHOTOS);
  const body = own ?? listingBody(item, tasks, { condition, price: parseAmount(price), currency, receipt, repairs, appraisal, notes }, today());
  const text = `${title.trim()}\n\n${body}`;
  const search = usedPriceUrl(item, settings.engine, getLang()), fresh = item.insurance?.value;
  // μόνο αν το θέλει ο χρήστης: το εξώφυλλο μπορεί να είναι το έντυπο και όχι το προϊόν
  const [cover, setCover] = useState<Blob | null>(null);
  const coverId = coverOf(item)?.blobId;
  useEffect(() => { let live = true; if (coverId) void blobStore.get(coverId).then((b) => { if (live && b) setCover(b); }); return () => { live = false; }; }, [coverId]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast(t('Αντιγράφηκε')); } catch { toast(t('Η αντιγραφή απέτυχε.'), 'error'); }
  };
  const share = async () => {
    setBusy(true);
    try { await shareListing(title.trim(), text, photos.photos.map((p) => p.blob)); } catch { toast(t('Η κοινοποίηση δεν άνοιξε.'), 'error'); } finally { setBusy(false); }
  };
  const row = (label: string, on: boolean, set: (v: boolean) => void) => <div className="flex items-center justify-between gap-3 py-2"><p className="text-[15px] font-semibold">{label}</p><Switch label={label} on={on} onChange={(v) => { set(v); setOwn(null); }} /></div>;
  return (
    <Sheet title={t('Ετοίμασε αγγελία')} onClose={onClose} footer={
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-plain" onClick={() => void copy()}>{t('Αντιγραφή κειμένου')}</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void share()}>{t('Κοινοποίηση')}</button>
      </div>
    }>
      <div className="space-y-4">
        <div role="radiogroup" aria-label={t('Κατάσταση')} className="flex flex-wrap gap-2">
          {conditions.map((c) => <button key={c} type="button" role="radio" aria-checked={condition === c} className={`chip ${condition === c ? 'chip-on' : ''}`} onClick={() => { setCondition(c); setOwn(null); }}>{conditionLabel(c)}</button>)}
        </div>
        <div>
          <label className="label" htmlFor="l-price">{t('Τιμή ({c})', { c: currency })}</label>
          <input id="l-price" className="input" inputMode="decimal" autoComplete="off" value={price} onChange={(e) => { setPrice(e.target.value); setOwn(null); }} />
          {fresh !== undefined && <p className="mt-1.5 text-[13px] text-ink-2">{item.appraisals?.length ? t('Τελευταία εκτίμηση: {x}', { x: fmtMoney(fresh, currency) }) : t('Ένα καινούργιο: {x}', { x: fmtMoney(fresh, currency) })}</p>}
          {search && <ExternalLink href={search} className="mt-1.5 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent">{t('Δες πόσο πωλούνται μεταχειρισμένα')}<IconExternal className="text-base" /></ExternalLink>}
        </div>
        <div>
          <p className="label">{t('Φωτογραφίες')}</p>
          <PhotoPick {...photos} alt={(n) => t('Φωτογραφία {n}', { n })} />
          {cover && !photos.photos.length && <button type="button" className="mt-2 text-[14px] font-semibold text-accent" onClick={() => void photos.add([cover])}>{t('Βάλε τη φωτογραφία της καρτέλας')}</button>}
        </div>
        <div>
          <label className="label" htmlFor="l-notes">{t('Τι άλλο να ξέρει ο αγοραστής')}</label>
          <textarea id="l-notes" className="input" rows={2} maxLength={2000} value={notes} placeholder={t('π.χ. μικρή γρατζουνιά στο πλάι, παραλαβή από κοντά')} onChange={(e) => { setNotes(e.target.value); setOwn(null); }} />
        </div>
        {(hasReceipt(item) || repaired || appraisalsOf(item).length > 0) && (
          <div className="divide-y divide-line">
            {hasReceipt(item) && row(t('Γράψε ότι υπάρχει απόδειξη'), receipt, setReceipt)}
            {repaired && row(t('Γράψε τις επισκευές'), repairs, setRepairs)}
            {appraisalsOf(item).length > 0 && row(t('Γράψε την εκτίμηση'), appraisal, setAppraisal)}
          </div>
        )}
        <div>
          <label className="label" htmlFor="l-title">{t('Τίτλος')}</label>
          <input id="l-title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-3"><label className="label" htmlFor="l-body">{t('Κείμενο')}</label>
            {own !== null && <button type="button" className="text-[14px] font-semibold text-accent" onClick={() => setOwn(null)}>{t('Από την αρχή')}</button>}</div>
          <textarea id="l-body" className="input" rows={8} value={body} onChange={(e) => setOwn(e.target.value)} />
        </div>
        <p className="text-[13px] leading-relaxed text-ink-2">{t('Δεν μπαίνουν σειριακός αριθμός, τι πλήρωσες, ή στοιχεία τεχνικών. Μην ανεβάζεις φωτογραφία της απόδειξης: μπορεί να έχει προσωπικά στοιχεία.')}</p>
        <button type="button" className="btn btn-ghost w-full" onClick={() => onSold(price)}>{t('Πουλήθηκε')}</button>
      </div>
    </Sheet>
  );
}
