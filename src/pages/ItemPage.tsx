/** Η καρτέλα ενός προϊόντος: εγχειρίδιο, σύνδεσμοι, εγγύηση, παραστατικό, στοιχεία, σημειώσεις. Κάθε αλλαγή αποθηκεύεται μόνη της. */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { categoryById } from '@/domain/categories';
import { coverOf, displayName } from '@/domain/model';
import { deleteItem, useItem } from '@/data/library';
import { useBlobUrl } from '@/hooks/useBlobUrl';
import { useWide } from '@/hooks/useWide';
import { t } from '@/i18n';
import { CategoryIcon } from '@/components/categoryIcons';
import { WarrantyBadge } from '@/components/WarrantyBadge';
import { ManualSection, OtherDocsSection, ReceiptSection } from '@/components/item/Documents';
import { FindManualSheet } from '@/components/item/FindManualSheet';
import { HistorySection } from '@/components/item/HistorySection';
import { LinksSection } from '@/components/item/Links';
import { WarrantySection } from '@/components/item/Warranty';
import { DetailsSection, NotesSection } from '@/components/item/Details';
import { RecyclingTipsSection } from '@/components/item/RecyclingTips';
import { toastDeleted } from '@/components/undoDelete';
import { PageBack } from '@/components/PageBack';
import type { ReceiptReading } from '@/components/item/ReceiptReading';
import { ClaimSheet } from '@/components/item/ClaimSheet';
import { AppraisalSection } from '@/components/item/AppraisalSection';
import { ListingSheet } from '@/components/item/ListingSheet';
import { GoneBanner } from '@/components/item/GoneBanner';
import { GoneSheet } from '@/components/item/GoneSheet';
import { ItemMenu } from '@/components/item/ItemMenu';
import { QuickActions } from '@/components/item/QuickActions';
import { RepairSheet } from '@/components/item/RepairSheet';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { CoverPhoto } from '@/components/item/CoverPhoto';

export default function ItemPage() {
  const { id } = useParams();
  const item = useItem(id);
  const nav = useNavigate();
  const wide = useWide();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  // μετά τη σάρωση (?find=1) ανοίγει κατευθείαν η εύρεση του ψηφιακού
  const [find, setFind] = useState(() => params.get('find') === '1');
  // μόνο τότε: το εγχειρίδιο κατεβαίνει αυτόματα από το QR του εντύπου, αν υπάρχει
  const [autoQr] = useState(() => params.get('find') === '1');
  // νέο προϊόν χωρίς σάρωση (?edit=1): τα στοιχεία ανοίγουν κατευθείαν σε επεξεργασία
  const [startEditing] = useState(() => params.get('edit') === '1');
  // ό,τι διαβάστηκε από το παραστατικό: μόνο για το προϊόν του, και μόνο όσο είναι ανοιχτή η καρτέλα
  const [reading, setReading] = useState<ReceiptReading | null>(null);
  const receipt = reading && reading.itemId === id ? reading.fields : undefined;
  const read = reading && reading.itemId === id ? reading : undefined;
  const [broken, setBroken] = useState<'claim' | 'choose' | 'repair' | null>(null);
  const [leaving, setLeaving] = useState<'listing' | 'gone' | { soldFor: string } | null>(null);
  const purchaseRef = useRef<HTMLDivElement>(null), manualRef = useRef<HTMLDivElement>(null), receiptRef = useRef<HTMLDivElement>(null);
  const show = (ref: RefObject<HTMLDivElement | null>) => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const cover = item ? coverOf(item) : undefined;
  const coverUrl = useBlobUrl(cover?.blobId);

  // το ?find / ?edit φεύγει από τη διεύθυνση, για να μην ξανανοίξει με «πίσω» ή ανανέωση· το state μένει (κλειδί της καρτέλας στο App)
  useEffect(() => { if (params.size) setParams({}, { replace: true, state }); }, [params, setParams, state]);

  if (!item) {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
        <p className="text-lg font-bold">{t('Το προϊόν δεν υπάρχει πια')}</p>
        <Link to="/" className="btn btn-soft mt-4">{t('Στη βιβλιοθήκη')}</Link>
      </div>
    );
  }

  const collectible = item.category === 'collectible';
  const title = displayName(item) || t('Χωρίς όνομα');
  const remove = async () => { await deleteItem(item.id); toastDeleted(t('Το προϊόν διαγράφηκε'), item.id); nav('/', { replace: true }); };

  return (
    <article className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        {item.gone ? <PageBack label={t('Πίσω στα παλιά προϊόντα')} onBack={() => nav('/home/old')} /> : wide ? <span /> : <PageBack label={t('Πίσω στη βιβλιοθήκη')} onBack={() => nav('/')} />}
        <ItemMenu item={item} onDelete={() => void remove()} onAction={(a) => (a === 'choose' ? setBroken('choose') : setLeaving(a))} />
      </div>

      <header className="flex items-center gap-4 pb-5 pt-1">
        <CoverPhoto item={item} title={title}>
          {coverUrl ? <img src={coverUrl} alt={t('Εξώφυλλο εντύπου')} className="size-full object-cover" /> : <CategoryIcon id={item.category} />}
        </CoverPhoto>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold leading-tight">{title}</h1>
          {item.name && (item.brand || item.model) && <p className="mt-0.5 text-[15px] text-ink-2">{item.brand} {item.model}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="badge badge-mute"><CategoryIcon id={item.category} className="text-sm" />{t(categoryById(item.category).label)}</span>
            {!item.gone && <WarrantyBadge item={item} short />}
          </div>
        </div>
      </header>

      {item.gone ? <GoneBanner item={item} /> : (
        <QuickActions item={item} onFind={() => setFind(true)} onBroken={() => setBroken('claim')}
          onSection={(kind) => show(kind === 'manual' ? manualRef : receiptRef)} />
      )}

      <div className="flex flex-col gap-4">
        {/* διάταξη «Ταυτότητα πρώτα» (23/11/2026) */}
        <DetailsSection item={item} startEditing={startEditing || (!item.name && !item.brand && !item.model)} serials={receipt?.serials} />
        {(collectible || item.appraisals?.length) && <AppraisalSection item={item} />}
        <div ref={manualRef} className="scroll-mt-4"><ManualSection item={item} onFind={() => setFind(true)} /></div>
        <div ref={purchaseRef} className="scroll-mt-4"><WarrantySection item={item} receipt={receipt} /></div>
        <div ref={receiptRef} className="scroll-mt-4">
          <ReceiptSection item={item} reading={read} onReading={(x) => setReading(x && { itemId: item.id, ...x })} onSeeFields={() => show(purchaseRef)} />
        </div>
        <HistorySection item={item} />
        <LinksSection item={item} />
        <OtherDocsSection item={item} />
        <NotesSection item={item} />
        {!item.gone && <RecyclingTipsSection item={item} />}
      </div>

      {broken === 'claim' && <ClaimSheet item={item} onClose={() => setBroken(null)} onChoose={collectible ? undefined : () => setBroken('choose')} />}
      {broken === 'choose' && <RepairSheet item={item} onClose={() => setBroken(null)} onClaim={() => setBroken('claim')} onRepair={() => setBroken('repair')} />}
      {broken === 'repair' && <TaskSheet preset={{ itemId: item.id, kind: 'repair' }} onClose={() => setBroken(null)} />}
      {leaving === 'listing' && <ListingSheet item={item} onClose={() => setLeaving(null)} onSold={(soldFor) => setLeaving({ soldFor })} />}
      {leaving && leaving !== 'listing' && <GoneSheet item={item} soldFor={leaving === 'gone' ? undefined : leaving.soldFor} onClose={() => setLeaving(null)} />}
      {find && <FindManualSheet item={item} autoQr={autoQr} onClose={() => setFind(false)} />}
    </article>
  );
}
